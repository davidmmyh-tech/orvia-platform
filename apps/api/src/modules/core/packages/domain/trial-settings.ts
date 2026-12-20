import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma, TrialSetting } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { fromLimitValue, LIMIT_FEATURES, parseLimits, toLimitValue, TRIAL_SETTING_ID, Trials } from "@/modules/core/entitlements/entitlements.module";
import { invalidFields } from "./errors";
import { flatten } from "./package-rules";
import { Packages } from "./packages";
import { PackagesEvent } from "./packages.events";
import { publicTrial, trialCardProblems } from "./trial-rules";
import type { SetTrialSettingDto, TrialSettingDto, TrialSettingStateDto } from "./trial-setting.dto";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The product's one trial setting (trial-and-limits.md, Trial): on or off, days, limits, and the
 * landing card. Saving changes only accounts activated afterwards; turning it on gives older
 * accounts their trial (Trials.backfill). The landing refreshes like a package change.
 */
@Injectable()
export class TrialSettings {
  constructor(
    private readonly prisma: PrismaService,
    private readonly packages: Packages,
    private readonly trials: Trials,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TrialSettings.name);
  }

  async state(): Promise<TrialSettingStateDto> {
    const now = this.clock.now();
    const [row, running, endedWithoutPlan, counts] = await Promise.all([
      this.prisma.trialSetting.findUnique({ where: { id: TRIAL_SETTING_ID } }),
      this.prisma.accountTrial.count({ where: { replacedAt: null, endsAt: { gt: now } } }),
      this.prisma.accountTrial.count({ where: { replacedAt: null, endsAt: { lte: now, gt: new Date(now.getTime() - MONTH_MS) } } }),
      this.counters.read(30),
    ]);
    return {
      setting: row ? await this.toDto(row) : null,
      onLanding: publicTrial(row) !== null,
      running,
      endedWithoutPlan,
      days: counts.days,
      refusals: { limit_refused_users: counts.series.limit_refused_users, limit_refused_workspaces: counts.series.limit_refused_workspaces, plan_required_refused: counts.series.plan_required_refused },
    };
  }

  async save(body: SetTrialSettingDto, actorId: string): Promise<TrialSettingStateDto> {
    const { card, problems } = trialCardProblems(body.card, body.showOnLanding);
    if (!card) throw invalidFields(problems);
    const limits = Object.fromEntries(LIMIT_FEATURES.map((f) => [f, fromLimitValue(body.limits[f])]));
    const now = this.clock.now();
    const data = { enabled: body.enabled, days: body.days, limits: limits as Prisma.InputJsonValue, card: card as Prisma.InputJsonValue, showOnLanding: body.showOnLanding, updatedAt: now, updatedById: actorId };

    const { before, after } = await this.prisma.$transaction(async (tx) => {
      const current = await tx.trialSetting.findUnique({ where: { id: TRIAL_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The trial setting changed since it was read");
      const includesMarketing = body.includesMarketing ?? current?.includesMarketing ?? true;
      const saved = current
        ? await tx.trialSetting.update({ where: { id: TRIAL_SETTING_ID }, data: { ...data, includesMarketing, revision: current.revision + 1 } })
        : await tx.trialSetting.create({ data: { id: TRIAL_SETTING_ID, ...data, includesMarketing } });
      const flatBefore = current ? audited(current) : {};
      const flatAfter = audited(saved);
      const changed = Object.keys(flatAfter).filter((key) => flatBefore[key] !== flatAfter[key]);
      if (changed.length) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.trialSettingsUpdated,
            target: { type: AuditTarget.trialSettings, id: TRIAL_SETTING_ID },
            before: Object.fromEntries(changed.map((key) => [key, flatBefore[key] ?? null])),
            after: Object.fromEntries(changed.map((key) => [key, flatAfter[key] ?? null])),
          },
          tx,
        );
      }
      return { before: current, after: saved };
    });
    this.logger.info({ event: PackagesEvent.trialSettingSaved, actorId, enabled: after.enabled, days: after.days }, "Trial setting saved");

    if (JSON.stringify(publicTrial(before)) !== JSON.stringify(publicTrial(after))) await this.packages.refreshPublic(actorId);
    // Running trials follow the setting: its limits, and its length moved by the change in days.
    if (before) {
      const limitsChanged = JSON.stringify(before.limits) !== JSON.stringify(after.limits);
      await this.trials.applySetting({ daysDelta: after.days - before.days, limits: limitsChanged ? (after.limits as Prisma.InputJsonValue) : null, includesMarketing: after.includesMarketing !== before.includesMarketing ? after.includesMarketing : null });
    }
    if (after.enabled) await this.trials.backfill();
    return this.state();
  }

  private async toDto(row: TrialSetting): Promise<TrialSettingDto> {
    const staff = row.updatedById ? await this.prisma.staffUser.findUnique({ where: { id: row.updatedById }, select: { displayName: true } }) : null;
    const limits = parseLimits(row.limits);
    return {
      enabled: row.enabled,
      days: row.days,
      limits: { users: toLimitValue(limits.users), workspaces: toLimitValue(limits.workspaces), aiCredits: toLimitValue(limits.aiCredits), storageMb: toLimitValue(limits.storageMb) },
      card: row.card as Record<string, unknown>,
      showOnLanding: row.showOnLanding,
      includesMarketing: row.includesMarketing,
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: staff?.displayName ?? null,
    };
  }
}

/** The setting as flat audit fields: `days`, `limits.users.max`, `card.name.en`. */
const audited = (row: TrialSetting) => flatten({ enabled: row.enabled, days: row.days, showOnLanding: row.showOnLanding, includesMarketing: row.includesMarketing, limits: row.limits as Record<string, unknown>, card: row.card as Record<string, unknown> });

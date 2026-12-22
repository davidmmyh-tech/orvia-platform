import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { FreeAccountSetting } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { DEFAULT_BASE_STORAGE_MB, FREE_ACCOUNT_SETTING_ID, PAYING_STATUSES, STORAGE_SETTING_ID } from "@/modules/core/entitlements/entitlements.module";
import type { FreeAccountSettingDto, FreeAccountStateDto, SetFreeAccountSettingDto } from "./free-account.dto";
import { Packages } from "./packages";
import { PackagesEvent } from "./packages.events";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The free account's one setting (free-account.md): the AI credits a new account gets once. A save
 * changes only accounts activated afterwards, and refreshes the landing, whose pricing shows the
 * free start. Its free storage is the base storage every account has, set with the storage
 * settings (files-and-storage.md).
 */
@Injectable()
export class FreeAccountSettings {
  constructor(
    private readonly prisma: PrismaService,
    private readonly packages: Packages,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FreeAccountSettings.name);
  }

  async state(): Promise<FreeAccountStateDto> {
    const now = this.clock.now();
    const [row, storage, freeAccounts, given, counts] = await Promise.all([
      this.prisma.freeAccountSetting.findUnique({ where: { id: FREE_ACCOUNT_SETTING_ID } }),
      this.prisma.storageSetting.findUnique({ where: { id: STORAGE_SETTING_ID }, select: { baseStorageMb: true } }),
      this.prisma.account.count({ where: { activatedAt: { not: null }, subscriptions: { none: { status: { in: [...PAYING_STATUSES] } } } } }),
      this.prisma.creditEntry.count({ where: { kind: "free_given", at: { gt: new Date(now.getTime() - MONTH_MS) } } }),
      this.counters.read(30),
    ]);
    return {
      setting: row ? await this.toDto(row) : null,
      baseStorageMb: storage?.baseStorageMb ?? DEFAULT_BASE_STORAGE_MB,
      freeAccounts,
      givenLast30Days: given,
      days: counts.days,
      refusals: { limit_refused_users: counts.series.limit_refused_users, limit_refused_workspaces: counts.series.limit_refused_workspaces, plan_required_refused: counts.series.plan_required_refused },
    };
  }

  async save(body: SetFreeAccountSettingDto, actorId: string): Promise<FreeAccountStateDto> {
    const now = this.clock.now();
    const changed = await this.prisma.$transaction(async (tx) => {
      const current = await tx.freeAccountSetting.findUnique({ where: { id: FREE_ACCOUNT_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The free account setting changed since it was read");
      const data = { aiCredits: body.aiCredits, updatedAt: now, updatedById: actorId };
      if (current) await tx.freeAccountSetting.update({ where: { id: FREE_ACCOUNT_SETTING_ID }, data: { ...data, revision: current.revision + 1 } });
      else await tx.freeAccountSetting.create({ data: { id: FREE_ACCOUNT_SETTING_ID, ...data } });
      if (current?.aiCredits !== body.aiCredits) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.freeAccountSettingsUpdated,
            target: { type: AuditTarget.freeAccountSettings, id: FREE_ACCOUNT_SETTING_ID },
            before: { aiCredits: current?.aiCredits ?? null },
            after: { aiCredits: body.aiCredits },
          },
          tx,
        );
      }
      return current?.aiCredits !== body.aiCredits;
    });
    if (changed) await this.packages.refreshPublic(actorId);
    this.logger.info({ event: PackagesEvent.freeAccountSaved, actorId, aiCredits: body.aiCredits }, "Free account setting saved");
    return this.state();
  }

  private async toDto(row: FreeAccountSetting): Promise<FreeAccountSettingDto> {
    const staff = row.updatedById ? await this.prisma.staffUser.findUnique({ where: { id: row.updatedById }, select: { displayName: true } }) : null;
    return { aiCredits: row.aiCredits, revision: row.revision, updatedAt: row.updatedAt.toISOString(), updatedBy: staff?.displayName ?? null };
  }
}

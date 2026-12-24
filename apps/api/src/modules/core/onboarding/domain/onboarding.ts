import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget, staffActor, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { brandReady } from "@/modules/core/brand/brand.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { ONBOARDING_STEPS, nextStep, onboards, type OnboardingStep } from "./onboarding-rules";
import type { AccountOnboardingDto, OnboardingDto, OnboardingSummaryDto } from "./onboarding.dto";
import { OnboardingEvent } from "./onboarding.events";

const incomplete = () => new AppException(ErrorCode.onboarding_incomplete, HttpStatus.CONFLICT, "A step of onboarding is not done");
const notOnboarding = () => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The account is not onboarding");
const accountSelect = { id: true, onboardingFrom: true, onboardedAt: true, onboardingWorkspaceId: true, introSeenAt: true } as const;
/** Each step's feature: off, the step is left out. */
const STEP_FLAGS = { brief: "workspace_brief", brand: "brand_assets", store: "sites" } as const;

/**
 * A new account's onboarding (docs/features/onboarding.md): whether it is held, its steps worked
 * out from the data each time, and its end. The dashboard follows what this answers.
 */
@Injectable()
export class Onboarding {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlags,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Onboarding.name);
  }

  /** Each account's onboarding, null for those not held (`auth_me`). */
  async forAccounts(accountIds: readonly string[]): Promise<Map<string, OnboardingDto | null>> {
    const result = new Map<string, OnboardingDto | null>(accountIds.map((id) => [id, null]));
    if (accountIds.length === 0 || !(await this.flags.isEnabled("onboarding"))) return result;
    const accounts = await this.prisma.account.findMany({ where: { id: { in: [...accountIds] }, onboardingFrom: { not: null }, onboardedAt: null, onboardingWorkspaceId: { not: null } }, select: accountSelect });
    for (const account of accounts) result.set(account.id, await this.stepsOf(account));
    return result;
  }

  async introSeen(accountId: string, userId: string): Promise<void> {
    const { count } = await this.prisma.account.updateMany({ where: { id: accountId, onboardedAt: null, onboardingFrom: { not: null }, introSeenAt: null }, data: { introSeenAt: this.clock.now() } });
    if (count > 0) this.logger.info({ event: OnboardingEvent.introSeen, accountId, userId }, "Onboarding: the team was met");
  }

  /** Ends onboarding once every step is done; the owner then lands on the chat. Finishing twice is fine. */
  async finish(accountId: string, userId: string): Promise<void> {
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: accountSelect });
    if (account.onboardedAt !== null || account.onboardingFrom === null) return;
    if (onboards(account, true) && (await this.stepsOf(account)).next !== null) throw incomplete();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.account.updateMany({ where: { id: accountId, onboardedAt: null }, data: { onboardedAt: this.clock.now() } });
      if (count > 0) await this.audit.record({ actor: userActor(userId), action: AuditAction.accountOnboarded, target: { type: AuditTarget.account, id: accountId } }, tx);
    });
    this.logger.info({ event: OnboardingEvent.finished, accountId, userId }, "Onboarding finished");
  }

  /** Staff end it for an account whose owner is stuck (a recovery). */
  async skip(accountId: string, staffId: string): Promise<void> {
    const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: accountSelect });
    if (!account) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such account");
    if (account.onboardingFrom === null || account.onboardedAt !== null) throw notOnboarding();
    const next = (await this.stepsOf(account)).next;
    await this.prisma.$transaction(async (tx) => {
      await tx.account.update({ where: { id: accountId }, data: { onboardedAt: this.clock.now() } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.accountOnboardingSkipped, target: { type: AuditTarget.account, id: accountId }, before: { step: next ?? "finish" } }, tx);
    });
    this.logger.info({ event: OnboardingEvent.skipped, accountId, staffId }, "Onboarding skipped by staff");
  }

  /** One account's onboarding, for staff. */
  async ofAccount(accountId: string): Promise<AccountOnboardingDto> {
    const account = await this.prisma.account.findUnique({ where: { id: accountId }, select: accountSelect });
    if (!account) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such account");
    const base = { startedAt: account.onboardingFrom, onboardedAt: account.onboardedAt };
    if (account.onboardedAt !== null) return { state: "finished", onboarding: null, ...base };
    if (!onboards(account, true)) return { state: "not_required", onboarding: null, ...base };
    return { state: "onboarding", onboarding: await this.stepsOf(account), ...base };
  }

  /** The admin's numbers. */
  async summary(): Promise<OnboardingSummaryDto> {
    const now = this.clock.now();
    const flagOn = await this.flags.isEnabled("onboarding");
    const waiting = await this.prisma.account.findMany({ where: { onboardingFrom: { not: null }, onboardedAt: null, onboardingWorkspaceId: { not: null } }, select: accountSelect });
    const atStep: OnboardingSummaryDto["atStep"] = { team: 0, brief: 0, brand: 0, store: 0, finish: 0 };
    for (const account of waiting) atStep[(await this.stepsOf(account)).next ?? "finish"] += 1;
    const since30 = new Date(now.getTime() - 30 * 86_400_000);
    const recent = await this.prisma.account.findMany({ where: { onboardingFrom: { not: null }, onboardedAt: { gte: since30 } }, select: { onboardingFrom: true, onboardedAt: true } });
    const since7 = now.getTime() - 7 * 86_400_000;
    const minutes = recent.map((a) => (a.onboardedAt!.getTime() - a.onboardingFrom!.getTime()) / 60_000).sort((x, y) => x - y);
    const median = minutes.length === 0 ? null : Math.round(minutes.length % 2 ? minutes[(minutes.length - 1) / 2]! : (minutes[minutes.length / 2 - 1]! + minutes[minutes.length / 2]!) / 2);
    return { onboarding: waiting.length, atStep, finishedLast7Days: recent.filter((a) => a.onboardedAt!.getTime() >= since7).length, medianMinutes: median, flagOn };
  }

  private async stepsOf(account: { introSeenAt: Date | null; onboardingWorkspaceId: string | null }): Promise<OnboardingDto> {
    const workspaceId = account.onboardingWorkspaceId!;
    const [flagsOn, brief, logo, colors, store] = await Promise.all([
      Promise.all(Object.entries(STEP_FLAGS).map(async ([step, flag]) => [step, await this.flags.isEnabled(flag)] as const)),
      this.prisma.workspaceBrief.findUnique({ where: { workspaceId }, select: { readyAt: true } }),
      this.prisma.workspaceFile.count({ where: { workspaceId, kind: "logo", logoSlot: { in: ["uploaded", "main"] }, status: "ready" } }),
      this.prisma.brandColor.findMany({ where: { workspaceId }, select: { role: true } }),
      this.prisma.store.findUnique({ where: { workspaceId }, select: { setUpAt: true } }),
    ]);
    const shown = new Map<string, boolean>(flagsOn);
    const done: Record<OnboardingStep, boolean> = {
      team: account.introSeenAt !== null,
      brief: !shown.get("brief") || (brief?.readyAt ?? null) !== null,
      brand: !shown.get("brand") || brandReady({ hasMainLogo: logo > 0, colors }),
      store: !shown.get("store") || (store?.setUpAt ?? null) !== null,
    };
    const steps = ONBOARDING_STEPS.filter((step) => step === "team" || shown.get(step)).map((key) => ({ key, done: done[key] }));
    return { workspaceId, steps, next: nextStep(done) };
  }
}

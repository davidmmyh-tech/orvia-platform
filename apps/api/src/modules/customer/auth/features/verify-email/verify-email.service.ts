/**
 * Completes a sign-up when its link is opened (sign-up-and-sign-in.md): creates the user, the account
 * and its first workspace, and signs the person in.
 */
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { CustomerAuthEvent, hashToken, looksLikeToken, SignupCompleter, tokenInvalid, UserSessionStore } from "@/modules/core/auth/auth.module";
import { ChosenPlans } from "@/modules/core/billing/billing.module";
import type { PlanChoiceDto } from "@/modules/core/packages/packages.module";

@Injectable()
export class VerifyEmailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completer: SignupCompleter,
    private readonly chosen: ChosenPlans,
    private readonly sessions: UserSessionStore,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VerifyEmailService.name);
  }

  /** Opening the link creates the user, account and workspace, and is the first sign-in. */
  async verify(token: string): Promise<{ sessionToken: string; workspaceId: string; accountId: string; plan: PlanChoiceDto | null }> {
    if (!looksLikeToken(token)) throw tokenInvalid();
    const now = this.clock.now();
    const created = await this.prisma.$transaction(async (tx) => {
      const pending = await tx.pendingSignup.findUnique({ where: { tokenHash: hashToken(token) } });
      if (!pending || pending.expiresAt <= now) return null;
      const done = await this.completer.complete(tx, pending, { activate: true });
      const plan = pending.planPackageKey && pending.planPeriod ? { packageKey: pending.planPackageKey, period: pending.planPeriod, workspaces: pending.planWorkspaces ?? 0, websites: pending.planWebsites ?? 0, creditBlocks: pending.planCreditBlocks ?? 0 } : null;
      // Kept with the account until it is paid: the way back for someone who leaves now (customize-a-plan.md).
      if (done && plan) await this.chosen.keep(tx, done.accountId, plan);
      return done && { ...done, plan };
    });
    if (!created) throw tokenInvalid();

    const sessionToken = await this.sessions.create(created.userId);
    this.logger.info({ event: CustomerAuthEvent.emailVerified, userId: created.userId, accountId: created.accountId }, "Email verified, account created");
    await this.counters.add("signups_verified");
    return { sessionToken, workspaceId: created.workspaceId, accountId: created.accountId, plan: created.plan };
  }
}

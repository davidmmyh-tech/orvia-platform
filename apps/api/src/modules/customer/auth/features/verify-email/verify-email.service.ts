import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { DailyCounters } from "../../../../../infra/metrics/daily-counters";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { CustomerAuthEvent } from "../../domain/auth.events";
import { tokenInvalid } from "../../domain/errors";
import { SignupCompleter } from "../../domain/signup-completer";
import { hashToken, looksLikeToken } from "../../domain/tokens";
import { UserSessionStore } from "../../domain/user-session.store";
import { Trials } from "../../../entitlements/entitlements.module";

@Injectable()
export class VerifyEmailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly completer: SignupCompleter,
    private readonly sessions: UserSessionStore,
    private readonly counters: DailyCounters,
    private readonly trials: Trials,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VerifyEmailService.name);
  }

  /** Opening the link creates the user, account and workspace, and is the first sign-in. */
  async verify(token: string): Promise<{ sessionToken: string; workspaceId: string }> {
    if (!looksLikeToken(token)) throw tokenInvalid();
    const now = this.clock.now();
    const created = await this.prisma.$transaction(async (tx) => {
      const pending = await tx.pendingSignup.findUnique({ where: { tokenHash: hashToken(token) } });
      if (!pending || pending.expiresAt <= now) return null;
      return this.completer.complete(tx, pending, { activate: true });
    });
    if (!created) throw tokenInvalid();

    const sessionToken = await this.sessions.create(created.userId);
    this.logger.info({ event: CustomerAuthEvent.emailVerified, userId: created.userId, accountId: created.accountId }, "Email verified, account created");
    await this.counters.add("signups_verified");
    if (created.trialStarted) await this.trials.announce(created.accountId);
    return { sessionToken, workspaceId: created.workspaceId };
  }
}

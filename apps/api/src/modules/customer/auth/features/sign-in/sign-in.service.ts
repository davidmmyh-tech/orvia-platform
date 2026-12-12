import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { DailyCounters } from "../../../../../infra/metrics/daily-counters";
import { AppException, RetryLaterException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { PasswordHasher } from "../../../../../common/security/password";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { Trials } from "../../../entitlements/entitlements.module";
import { Notifications } from "../../../notifications/notifications.module";
import { CustomerAuthEvent, type LoginFailureReason } from "../../domain/auth.events";
import { normalizeEmail } from "../../domain/email";
import { invalidCredentials } from "../../domain/errors";
import { DashboardLinks } from "../../domain/links";
import { SignInLimiter } from "../../domain/sign-in-limiter";
import { UserSessionStore } from "../../domain/user-session.store";

@Injectable()
export class SignInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: UserSessionStore,
    private readonly limiter: SignInLimiter,
    private readonly notifications: Notifications,
    private readonly links: DashboardLinks,
    private readonly counters: DailyCounters,
    private readonly trials: Trials,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SignInService.name);
  }

  /**
   * Returns a new session token. Wrong email and wrong password are the same error and take the
   * same time (one password check either way). Signing in before verifying answers
   * email_not_verified only to someone who typed that pending sign-up's password.
   */
  async login(rawEmail: string, password: string, ip: string): Promise<string> {
    const email = normalizeEmail(rawEmail);
    const wait = await this.limiter.check(email, ip);
    if (wait) {
      this.logger.warn({ event: CustomerAuthEvent.loginFailed, reason: wait.reason satisfies LoginFailureReason }, "Customer sign-in delayed");
      throw new RetryLaterException(ErrorCode.sign_in_delayed, Math.ceil(wait.waitMs / 1000), "Too many failed sign-ins; wait before trying again");
    }

    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, name: true, locale: true, passwordHash: true } });
    // No user: check the latest pending sign-up's password instead, so the work is the same.
    const pending = user ? null : await this.prisma.pendingSignup.findFirst({ where: { email }, orderBy: { createdAt: "desc" }, select: { passwordHash: true } });
    const matches = await this.passwords.verify(user?.passwordHash ?? pending?.passwordHash ?? null, password);

    if (!user || !matches) {
      const reason: LoginFailureReason = user ? "wrong_password" : matches ? "not_verified" : "unknown_email";
      const { blockStarted } = await this.limiter.fail(email, ip);
      this.logger.warn({ event: CustomerAuthEvent.loginFailed, reason, userId: user?.id }, "Customer sign-in failed");
      await this.counters.add("sign_in_failed");
      if (blockStarted) await this.counters.add("sign_in_blocked");
      if (blockStarted && user) {
        this.logger.warn({ event: CustomerAuthEvent.loginBlocked, userId: user.id }, "Customer sign-in blocked for one IP");
        await this.notifications.send(
          { template: "sign_in_blocked", to: email, locale: user.locale, params: { name: user.name, resetLink: this.links.forgotPassword() } },
          `sign-in-blocked-${user.id}-${this.clock.now().getTime()}`,
        );
      }
      if (reason === "not_verified") throw new AppException(ErrorCode.email_not_verified, HttpStatus.FORBIDDEN, "Confirm your email first");
      throw invalidCredentials();
    }

    await this.limiter.clear(email, ip);
    // A new session id at every sign-in (no session fixation).
    const token = await this.sessions.create(user.id);
    const now = this.clock.now();
    const trialsStarted = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      // Verified by staff: the first sign-in activates the account and starts its trial (sign-up-and-sign-in.md, Verify by hand).
      const waiting = await tx.account.findMany({ where: { activatedAt: null, members: { some: { userId: user.id, role: "owner" } } }, select: { id: true } });
      const started: string[] = [];
      for (const { id } of waiting) {
        await tx.account.update({ where: { id }, data: { activatedAt: now } });
        if (await this.trials.decide(tx, id)) started.push(id);
      }
      return started;
    });
    for (const accountId of trialsStarted) await this.trials.announce(accountId);
    this.logger.info({ event: CustomerAuthEvent.loginSucceeded, userId: user.id }, "Customer signed in");
    return token;
  }
}

/**
 * Resetting a forgotten password (sign-up-and-sign-in.md). Asking answers the same whether the email
 * has a user or not; setting the password ends every session and does not sign in.
 */
import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { PasswordHasher } from "@/common/security/password";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { CustomerAuthEvent, DashboardLinks, EmailQuota, hashToken, looksLikeToken, newToken, normalizeEmail, RESET_TOKEN_MS, SignInLimiter, tokenInvalid, UserSessionStore } from "@/modules/core/auth/auth.module";
import type { PlanChoiceDto } from "@/modules/core/packages/packages.module";

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: UserSessionStore,
    private readonly limiter: SignInLimiter,
    private readonly notifications: Notifications,
    private readonly quota: EmailQuota,
    private readonly links: DashboardLinks,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PasswordResetService.name);
  }

  /** Emails a reset link when the email has a user, carrying on a plan chosen before it. Answers the same either way. */
  async request(rawEmail: string, plan?: PlanChoiceDto): Promise<void> {
    const email = normalizeEmail(rawEmail);
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, name: true, locale: true } });
    if (!user || !(await this.quota.take("reset", email))) return;

    const now = this.clock.now();
    const { token, hash } = newToken();
    const data = { tokenHash: hash, newEmail: null, expiresAt: new Date(now.getTime() + RESET_TOKEN_MS), createdAt: now };
    // One live reset link per user: a new one replaces the previous.
    await this.prisma.userToken.upsert({ where: { userId_kind: { userId: user.id, kind: "password_reset" } }, create: { userId: user.id, kind: "password_reset", ...data }, update: data });
    await this.notifications.send(
      { template: "password_reset", to: email, locale: user.locale, params: { name: user.name, link: this.links.resetPassword(token, plan) } },
      `reset-${user.id}-${hash.slice(0, 16)}`,
    );
    this.logger.info({ event: CustomerAuthEvent.passwordResetRequested, userId: user.id }, "Password reset requested");
  }

  /** Sets the new password, ends every session and tells the owner. Does not sign in. */
  async reset(token: string, password: string): Promise<void> {
    if (!looksLikeToken(token)) throw tokenInvalid();
    const now = this.clock.now();
    const passwordHash = await this.passwords.hash(password);
    const user = await this.prisma.$transaction(async (tx) => {
      const row = await tx.userToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { select: { id: true, email: true, name: true, locale: true } } } });
      if (!row || row.kind !== "password_reset" || row.expiresAt <= now) return null;
      await tx.userToken.delete({ where: { id: row.id } });
      await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
      return row.user;
    });
    if (!user) throw tokenInvalid();

    await this.sessions.revokeAll(user.id);
    // Proved they own the inbox: any sign-in delay on this email ends.
    await this.limiter.clear(user.email);
    await this.notifications.send({ template: "password_changed", to: user.email, locale: user.locale, params: { name: user.name } }, `password-changed-${user.id}-${now.getTime()}`);
    this.logger.info({ event: CustomerAuthEvent.passwordReset, userId: user.id }, "Password reset");
  }
}

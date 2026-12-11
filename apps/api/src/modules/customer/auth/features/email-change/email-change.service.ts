import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { PasswordHasher } from "../../../../../common/security/password";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { Notifications } from "../../../notifications/notifications.module";
import { CustomerAuthEvent } from "../../domain/auth.events";
import type { AuthenticatedUser } from "../../domain/authenticated-user";
import { normalizeEmail } from "../../domain/email";
import { EmailQuota } from "../../domain/email-quota";
import { invalidCredentials, tokenInvalid } from "../../domain/errors";
import { DashboardLinks } from "../../domain/links";
import { EMAIL_CHANGE_TOKEN_MS, hashToken, looksLikeToken, newToken } from "../../domain/tokens";

@Injectable()
export class EmailChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly notifications: Notifications,
    private readonly quota: EmailQuota,
    private readonly links: DashboardLinks,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EmailChangeService.name);
  }

  /**
   * Sends a link to the new address. If that address already has a user, it gets a notice
   * instead, and the answer is the same, so nobody learns whose address it is.
   */
  async request(user: AuthenticatedUser, rawNewEmail: string, password: string): Promise<void> {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!(await this.passwords.verify(passwordHash, password))) throw invalidCredentials();

    const newEmail = normalizeEmail(rawNewEmail);
    if (newEmail === user.email) return;
    const now = this.clock.now();
    const owner = await this.prisma.user.findUnique({ where: { email: newEmail }, select: { id: true, name: true, locale: true } });
    if (owner) {
      if (await this.quota.take("notice", newEmail)) {
        await this.notifications.send(
          { template: "email_change_existing", to: newEmail, locale: owner.locale, params: { name: owner.name } },
          `email-change-existing-${owner.id}-${now.getTime()}`,
        );
      }
    } else if (await this.quota.take("email_change", newEmail)) {
      const { token, hash } = newToken();
      const data = { tokenHash: hash, newEmail, expiresAt: new Date(now.getTime() + EMAIL_CHANGE_TOKEN_MS), createdAt: now };
      await this.prisma.userToken.upsert({ where: { userId_kind: { userId: user.id, kind: "email_change" } }, create: { userId: user.id, kind: "email_change", ...data }, update: data });
      await this.notifications.send(
        { template: "confirm_email_change", to: newEmail, locale: user.locale, params: { name: user.name, link: this.links.confirmEmail(token) } },
        `email-change-${user.id}-${hash.slice(0, 16)}`,
      );
    }
    this.logger.info({ event: CustomerAuthEvent.emailChangeRequested, userId: user.id }, "Email change requested");
  }

  /** Switches the address and tells the old one. */
  async confirm(token: string): Promise<void> {
    if (!looksLikeToken(token)) throw tokenInvalid();
    const now = this.clock.now();
    const row = await this.prisma.userToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { select: { id: true, email: true, name: true, locale: true } } } });
    if (!row || row.kind !== "email_change" || !row.newEmail || row.expiresAt <= now) throw tokenInvalid();

    const taken = await this.prisma.user.findUnique({ where: { email: row.newEmail }, select: { id: true } });
    if (taken) {
      await this.prisma.userToken.delete({ where: { id: row.id } });
      throw new AppException(ErrorCode.email_taken, HttpStatus.CONFLICT, "That email belongs to another user now");
    }
    try {
      await this.prisma.$transaction([
        this.prisma.userToken.delete({ where: { id: row.id } }),
        this.prisma.user.update({ where: { id: row.userId }, data: { email: row.newEmail } }),
        // A sign-up waiting on the new address can never become a user now.
        this.prisma.pendingSignup.deleteMany({ where: { email: row.newEmail } }),
      ]);
    } catch (error) {
      // Someone took the address between the check and the update (unique index).
      if ((error as { code?: string }).code === "P2002") throw new AppException(ErrorCode.email_taken, HttpStatus.CONFLICT, "That email belongs to another user now");
      throw error;
    }

    const old = row.user;
    await this.notifications.send({ template: "email_changed", to: old.email, locale: old.locale, params: { name: old.name } }, `email-changed-${old.id}-${now.getTime()}`);
    this.logger.info({ event: CustomerAuthEvent.emailChanged, userId: old.id }, "Email changed");
  }
}

import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { PasswordHasher } from "@/common/security/password";
import type { Locale } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type AuthenticatedUser, CustomerAuthEvent, invalidCredentials, type MeUserDto, readPersonPhone, UserSessionStore } from "@/modules/core/auth/auth.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";

/** The signed-in person's own profile: their name, mobile and language, their password, and confirming it. */
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: UserSessionStore,
    private readonly notifications: Notifications,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProfileService.name);
  }

  async update(userId: string, change: { name?: string; phone?: string | null; locale?: Locale }): Promise<MeUserDto> {
    const saved = await this.prisma.user.update({
      where: { id: userId },
      data: { ...(change.name !== undefined ? { name: change.name.trim() } : {}), ...(change.phone !== undefined ? { phone: readPersonPhone(change.phone) } : {}), ...(change.locale ? { locale: change.locale } : {}) },
      select: { id: true, email: true, name: true, phone: true, locale: true },
    });
    this.logger.info({ event: CustomerAuthEvent.profileUpdated, userId, fields: Object.keys(change) }, "Profile updated");
    return saved;
  }

  /** Needs the current password. Ends every other session and emails "password changed". */
  async changePassword(user: AuthenticatedUser, currentPassword: string, newPassword: string): Promise<void> {
    await this.assertPassword(user.id, currentPassword);
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await this.passwords.hash(newPassword) } });
    await this.sessions.revokeAll(user.id, user.session.id);
    await this.sessions.confirm(user.session.id);
    await this.notifications.send({ template: "password_changed", to: user.email, locale: user.locale, params: { name: user.name } }, `password-changed-${user.id}-${this.clock.now().getTime()}`);
    this.logger.info({ event: CustomerAuthEvent.passwordChanged, userId: user.id }, "Password changed");
  }

  /** The password given again, before something that cannot be undone: the session is marked as confirmed now. */
  async confirmPassword(user: AuthenticatedUser, password: string): Promise<void> {
    await this.assertPassword(user.id, password);
    await this.sessions.confirm(user.session.id);
    this.logger.info({ event: CustomerAuthEvent.passwordConfirmed, userId: user.id }, "Customer confirmed their password");
  }

  private async assertPassword(userId: string, password: string): Promise<void> {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    if (!(await this.passwords.verify(passwordHash, password))) throw invalidCredentials();
  }
}

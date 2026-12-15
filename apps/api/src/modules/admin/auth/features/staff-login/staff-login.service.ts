/**
 * Checks a staff username and password and opens a session (staff-login.md). Every failure answers the
 * same way, so nothing tells a guesser which part was wrong.
 */
import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { AuthEvent, type LoginFailureReason } from "../../domain/auth.events";
import { PasswordHasher } from "@/common/security/password";
import { SessionStore } from "../../domain/session.store";
import { normalizeUsername } from "../../domain/username";

@Injectable()
export class StaffLoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: SessionStore,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StaffLoginService.name);
  }

  /** Returns a new session token. Every failure is the same invalid_credentials error. */
  async login(username: string, password: string): Promise<string> {
    const staff = await this.prisma.staffUser.findUnique({ where: { username: normalizeUsername(username) } });
    const passwordMatches = await this.passwords.verify(staff?.passwordHash ?? null, password);

    const reason: LoginFailureReason | null = !staff
      ? "unknown_username"
      : !passwordMatches
        ? "wrong_password"
        : staff.disabledAt
          ? "disabled"
          : null;

    if (!staff || reason) {
      this.logger.warn({ event: AuthEvent.loginFailed, reason, staffId: staff?.id }, "Staff login failed");
      throw new AppException(ErrorCode.invalid_credentials, HttpStatus.UNAUTHORIZED, "Invalid username or password");
    }

    // A new session id at every sign-in (no session fixation).
    const token = await this.sessions.create(staff.id);
    await this.prisma.staffUser.update({ where: { id: staff.id }, data: { lastLoginAt: this.clock.now() } });
    this.logger.info({ event: AuthEvent.loginSucceeded, staffId: staff.id }, "Staff signed in");
    return token;
  }
}

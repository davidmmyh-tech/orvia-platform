/**
 * Sets a new password for a staff account and ends its sessions, from the admin or from the server's
 * `staff:reset-password` script (staff-login.md).
 */
import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { PrismaService } from "@/infra/database/prisma.service";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { generatePassword, normalizeUsername, PasswordHasher, SessionStore } from "@/modules/admin/auth/auth.module";
import type { GeneratedPasswordDto } from "../../domain/staff-account.dto";
import { StaffEvent } from "../../domain/staff.events";

@Injectable()
export class ResetStaffPasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly sessions: SessionStore,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ResetStaffPasswordService.name);
  }

  /** Sets a new password and ends that person's sessions. `actorId` is null on the server (staff:reset-password). */
  async reset(target: { id: string } | { username: string }, password: string | undefined, actorId: string | null): Promise<GeneratedPasswordDto> {
    const where = "id" in target ? { id: target.id } : { username: normalizeUsername(target.username) };
    const staff = await this.prisma.staffUser.findUnique({ where, select: { id: true } });
    if (!staff) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Staff account not found");

    const generatedPassword = password ? null : generatePassword();
    const passwordHash = await this.passwords.hash(password ?? generatedPassword!);
    await this.prisma.$transaction(async (tx) => {
      await tx.staffUser.update({ where: { id: staff.id }, data: { passwordHash } });
      await this.audit.record({ actor: staffActor(actorId), action: AuditAction.staffPasswordReset, target: { type: AuditTarget.staff, id: staff.id } }, tx);
    });
    await this.sessions.revokeAll(staff.id);

    this.logger.info({ event: StaffEvent.passwordReset, actorId, staffId: staff.id }, "Staff password reset");
    return { generatedPassword };
  }
}

import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { StaffRole } from "@/generated/prisma/enums";
import { AuditAction, type AuditFields, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { SessionStore } from "@/modules/admin/auth/auth.module";
import { type StaffAccountDto, toStaffAccount } from "./staff-account.dto";
import { StaffEvent } from "./staff.events";

export interface StaffChange {
  displayName?: string;
  role?: StaffRole;
  /** False disables the account and ends its sessions; true enables it again. */
  active?: boolean;
}

/** Staff accounts as admins see and change them (staff-login.md). Creating one and resetting a password have their own services. */
@Injectable()
export class StaffAccounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionStore,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StaffAccounts.name);
  }

  async list(): Promise<StaffAccountDto[]> {
    const staff = await this.prisma.staffUser.findMany({ orderBy: { createdAt: "asc" } });
    return staff.map(toStaffAccount);
  }

  /** Changes a name, role or status. An admin cannot change their own role or disable themselves, so one admin always remains. */
  async update(staffId: string, change: StaffChange, actorId: string): Promise<StaffAccountDto> {
    const existing = await this.prisma.staffUser.findUnique({ where: { id: staffId } });
    if (!existing) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Staff account not found");

    const changesRole = change.role !== undefined && change.role !== existing.role;
    const disables = change.active === false && existing.disabledAt === null;
    const enables = change.active === true && existing.disabledAt !== null;
    if (staffId === actorId && (changesRole || disables)) {
      throw new AppException(ErrorCode.cannot_change_own_account, HttpStatus.BAD_REQUEST, "Cannot change own role or disable self");
    }

    const renames = change.displayName !== undefined && change.displayName !== existing.displayName;
    const staff = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.staffUser.update({
        where: { id: staffId },
        data: {
          displayName: change.displayName,
          role: change.role,
          disabledAt: disables ? this.clock.now() : enables ? null : undefined,
        },
      });
      if (changesRole || disables || enables || renames) {
        // Changed fields only; a name is personal data, so only the fact that it changed is kept.
        const before: AuditFields = {};
        const after: AuditFields = {};
        if (changesRole) [before.role, after.role] = [existing.role, updated.role];
        if (disables || enables) [before.active, after.active] = [disables, enables];
        if (renames) after.displayNameChanged = true;
        await this.audit.record({ actor: staffActor(actorId), action: AuditAction.staffUpdated, target: { type: AuditTarget.staff, id: staffId }, before, after }, tx);
      }
      return updated;
    });

    if (disables) await this.sessions.revokeAll(staffId);
    const log = { actorId, staffId };
    if (changesRole) this.logger.info({ ...log, event: StaffEvent.roleChanged, role: staff.role }, "Staff role changed");
    if (disables) this.logger.info({ ...log, event: StaffEvent.disabled }, "Staff account disabled");
    if (enables) this.logger.info({ ...log, event: StaffEvent.enabled }, "Staff account enabled");
    return toStaffAccount(staff);
  }
}

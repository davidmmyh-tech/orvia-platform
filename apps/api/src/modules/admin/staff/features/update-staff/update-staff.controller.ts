import { Body, Controller, HttpStatus, Param, ParseUUIDPipe, Patch } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { StaffRole } from "../../../../../generated/prisma/enums";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { AuditAction, type AuditFields, AuditLog, AuditTarget, staffActor } from "../../../../../infra/audit/audit.module";
import { type AuthenticatedStaff, CurrentStaff, SessionStore, StaffOnly } from "../../../auth/auth.module";
import { StaffAccountDto, toStaffAccount } from "../../domain/staff-account.dto";
import { StaffEvent } from "../../domain/staff.events";

export class UpdateStaffDto {
  @ApiPropertyOptional({ description: "Name shown in the admin.", example: "Test Editor", minLength: 1, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName?: string;

  @ApiPropertyOptional({ enum: StaffRole, enumName: "StaffRole", example: "admin" })
  @IsOptional()
  @IsEnum(StaffRole)
  role?: StaffRole;

  @ApiPropertyOptional({ description: "False disables the account and ends its sessions; true enables it again.", example: false })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

@ApiTags("staff", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@Controller("staff")
export class UpdateStaffController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionStore,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(UpdateStaffController.name);
  }

  @Patch(":staffId")
  @ApiOperation({
    operationId: "staff_update",
    summary: "Change a staff account's name, role or status",
    description: "Admin role only. An admin cannot change their own role or disable themselves, so one admin always remains.",
  })
  @ApiDataResponse(StaffAccountDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` or `cannot_change_own_account`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not an admin) or `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async update(
    @Param("staffId", new ParseUUIDPipe()) staffId: string,
    @Body() body: UpdateStaffDto,
    @CurrentStaff() actor: AuthenticatedStaff,
  ): Promise<StaffAccountDto> {
    const existing = await this.prisma.staffUser.findUnique({ where: { id: staffId } });
    if (!existing) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Staff account not found");

    const changesRole = body.role !== undefined && body.role !== existing.role;
    const disables = body.active === false && existing.disabledAt === null;
    const enables = body.active === true && existing.disabledAt !== null;
    if (staffId === actor.id && (changesRole || disables)) {
      throw new AppException(ErrorCode.cannot_change_own_account, HttpStatus.BAD_REQUEST, "Cannot change own role or disable self");
    }

    const renames = body.displayName !== undefined && body.displayName !== existing.displayName;
    const staff = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.staffUser.update({
        where: { id: staffId },
        data: {
          displayName: body.displayName,
          role: body.role,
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
        await this.audit.record({ actor: staffActor(actor.id), action: AuditAction.staffUpdated, target: { type: AuditTarget.staff, id: staffId }, before, after }, tx);
      }
      return updated;
    });

    if (disables) await this.sessions.revokeAll(staffId);
    const log = { actorId: actor.id, staffId };
    if (changesRole) this.logger.info({ ...log, event: StaffEvent.roleChanged, role: staff.role }, "Staff role changed");
    if (disables) this.logger.info({ ...log, event: StaffEvent.disabled }, "Staff account disabled");
    if (enables) this.logger.info({ ...log, event: StaffEvent.enabled }, "Staff account enabled");
    return toStaffAccount(staff);
  }
}

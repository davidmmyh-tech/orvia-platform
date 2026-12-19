/** Staff admins change a staff account's name, role or status (staff-login.md). */
import { Body, Controller, Param, ParseUUIDPipe, Patch } from "@nestjs/common";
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
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffRole } from "@/generated/prisma/enums";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { StaffAccountDto } from "../../domain/staff-account.dto";
import { StaffAccounts } from "../../domain/staff-accounts";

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
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("staff")
export class UpdateStaffController {
  constructor(private readonly staff: StaffAccounts) {}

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
  update(
    @Param("staffId", new ParseUUIDPipe()) staffId: string,
    @Body() body: UpdateStaffDto,
    @CurrentStaff() actor: AuthenticatedStaff,
  ): Promise<StaffAccountDto> {
    return this.staff.update(staffId, body, actor.id);
  }
}

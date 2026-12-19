/**
 * Staff admins set a new password for a staff account; it is shown once and that person's sessions end
 * (staff-login.md).
 */
import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { OptionalPasswordField } from "../../domain/password-field";
import { GeneratedPasswordDto } from "../../domain/staff-account.dto";
import { ResetStaffPasswordService } from "./reset-staff-password.service";

export class ResetStaffPasswordDto {
  @OptionalPasswordField()
  password?: string;
}

@ApiTags("staff", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("staff")
export class ResetStaffPasswordController {
  constructor(private readonly service: ResetStaffPasswordService) {}

  @Post(":staffId/password")
  @HttpCode(200)
  @ApiOperation({
    operationId: "staff_resetPassword",
    summary: "Set a new password for a staff account",
    description: "Admin role only. Ends that person's open sessions. Passwords cannot be retrieved, only replaced.",
  })
  @ApiDataResponse(GeneratedPasswordDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not an admin) or `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  reset(
    @Param("staffId", new ParseUUIDPipe()) staffId: string,
    @Body() body: ResetStaffPasswordDto,
    @CurrentStaff() actor: AuthenticatedStaff,
  ): Promise<GeneratedPasswordDto> {
    return this.service.reset({ id: staffId }, body.password, actor.id);
  }
}

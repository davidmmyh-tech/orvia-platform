/** Staff admins create a staff account; the generated password is shown once (staff-login.md). */
import { Body, Controller, HttpStatus, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { CreatedStaffDto, CreateStaffDto } from "./create-staff.dto";
import { CreateStaffService } from "./create-staff.service";

@ApiTags("staff", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("staff")
export class CreateStaffController {
  constructor(private readonly service: CreateStaffService) {}

  @Post()
  @ApiOperation({
    operationId: "staff_create",
    summary: "Create a staff account",
    description: "Admin role only. The admin passes the username and password on to the person directly.",
  })
  @ApiDataResponse(CreatedStaffDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not an admin) or `csrf_invalid`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`username_taken`" })
  create(@Body() body: CreateStaffDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<CreatedStaffDto> {
    return this.service.create(body, actor.id);
  }
}

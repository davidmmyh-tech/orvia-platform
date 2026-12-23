/** The signed-in staff member, read by the admin app when it opens (staff-login.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import type { AuthenticatedStaff } from "../../domain/authenticated-staff";
import { AnyStaff, CurrentStaff } from "../../domain/decorators";
import { StaffProfileDto } from "../../domain/staff-profile.dto";

@ApiTags("auth", "admin")
@ApiCookieAuth("orvistra_staff_session")
@AnyStaff()
@Controller("auth/staff")
export class StaffMeController {
  @Get("me")
  @ApiOperation({ operationId: "auth_staffMe", summary: "The signed-in staff member" })
  @ApiDataResponse(StaffProfileDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: not signed in, or the session ended." })
  me(@CurrentStaff() staff: AuthenticatedStaff): StaffProfileDto {
    return staff;
  }
}

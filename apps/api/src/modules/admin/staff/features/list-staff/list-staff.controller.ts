/** Staff admins list the staff accounts (staff-login.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { StaffAccountDto } from "../../domain/staff-account.dto";
import { StaffAccounts } from "../../domain/staff-accounts";

@ApiTags("staff", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("staff")
export class ListStaffController {
  constructor(private readonly staff: StaffAccounts) {}

  @Get()
  @ApiOperation({ operationId: "staff_list", summary: "List staff accounts", description: "Admin role only. Oldest first." })
  @ApiDataListResponse(StaffAccountDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  list(): Promise<StaffAccountDto[]> {
    return this.staff.list();
  }
}

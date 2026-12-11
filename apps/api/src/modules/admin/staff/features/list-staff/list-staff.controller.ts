import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { StaffOnly } from "../../../auth/auth.module";
import { StaffAccountDto, toStaffAccount } from "../../domain/staff-account.dto";

@ApiTags("staff", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@Controller("staff")
export class ListStaffController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ operationId: "staff_list", summary: "List staff accounts", description: "Admin role only. Oldest first." })
  @ApiDataListResponse(StaffAccountDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  async list(): Promise<StaffAccountDto[]> {
    const staff = await this.prisma.staffUser.findMany({ orderBy: { createdAt: "asc" } });
    return staff.map(toStaffAccount);
  }
}

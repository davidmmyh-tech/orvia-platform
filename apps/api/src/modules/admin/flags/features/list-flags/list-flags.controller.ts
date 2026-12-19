/** Staff admins list every feature flag with its state (feature-flags-and-audit.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { FeatureFlags, FlagDto, toFlag } from "@/modules/core/flags/flags.module";

@ApiTags("flags", "admin")
@ApiCookieAuth("orvistra_staff_session")
@StaffOnly("admin")
@Controller("flags")
export class ListFlagsController {
  constructor(private readonly flags: FeatureFlags) {}

  @Get()
  @ApiOperation({ operationId: "flags_list", summary: "List feature flags", description: "Admin role only. Every flag the API knows, in a fixed order." })
  @ApiDataListResponse(FlagDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not an admin." })
  async list(): Promise<FlagDto[]> {
    return (await this.flags.list()).map(toFlag);
  }
}

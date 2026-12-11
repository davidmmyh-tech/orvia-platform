import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { StaffOnly } from "../../../auth/auth.module";
import { FeatureFlags } from "../../domain/feature-flags";
import { FlagDto, toFlag } from "../../domain/flag.dto";

@ApiTags("flags", "admin")
@ApiCookieAuth("orvia_staff_session")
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

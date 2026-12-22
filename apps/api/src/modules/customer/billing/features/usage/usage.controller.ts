import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership } from "@/modules/core/accounts/accounts.module";
import { Entitlements, UsageDto } from "@/modules/core/entitlements/entitlements.module";

/** What the account uses against its plan's limits (free-account.md). */
@ApiTags("billing")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/usage")
export class UsageController {
  constructor(private readonly entitlements: Entitlements) {}

  @Get()
  @AccountAccess("member")
  @DuringDeletion()
  @ApiOperation({
    operationId: "usage_get",
    summary: "Usage against the plan's limits",
    description: "Every member, read-only; also while the account is suspended or being deleted. Where the limits come from (subscription, or none: the free account), each limit with what is in use, and whether limits are enforced.",
  })
  @ApiDataResponse(UsageDto)
  get(@CurrentMember() caller: Membership): Promise<UsageDto> {
    return this.entitlements.usage(caller.accountId);
  }
}

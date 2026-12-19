import { Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { AccountAccess, CurrentMember, type Membership } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { PlanRequests } from "@/modules/core/entitlements/entitlements.module";

/** "Ask the owner" while the account has no plan (trial-and-limits.md). */
@ApiTags("billing")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/plan-request")
export class PlanRequestController {
  constructor(private readonly requests: PlanRequests) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountAccess("member")
  @ApiOperation({
    operationId: "planRequest_send",
    summary: "Ask the owner to choose a plan",
    description: "Admins and members, while the account has no plan: emails the owner. Once a day per person and account.",
  })
  @ApiNoContentResponse({ description: "The owner was emailed." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: the owner chooses the plan themselves; or not a member." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: the account has a plan." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`: already asked today." })
  async send(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.requests.ask(caller.accountId, caller.role, { id: user.id, name: user.name });
  }
}

import { Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { AccountAccess, CurrentMember, type Membership } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { Onboarding } from "@/modules/core/onboarding/onboarding.module";

/**
 * The owner's own moves in onboarding (docs/features/onboarding.md). Its state is read in
 * `auth_me`; the other steps save through their features' own routes.
 */
@ApiTags("onboarding")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: only the account's owner." })
@Controller("accounts/:accountId/onboarding")
export class OnboardingController {
  constructor(private readonly onboarding: Onboarding) {}

  @Post("intro")
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountAccess("owner")
  @ApiOperation({ operationId: "onboarding_introSeen", summary: "The owner met the team", description: "Marks the first step done. Again, or on an account not onboarding, changes nothing." })
  @ApiNoContentResponse({ description: "Done." })
  async introSeen(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.onboarding.introSeen(caller.accountId, user.id);
  }

  @Post("finish")
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountAccess("owner")
  @ApiOperation({ operationId: "onboarding_finish", summary: "Finish onboarding", description: "Once every step is done: the account is set up and the dashboard opens the chat. Again changes nothing." })
  @ApiNoContentResponse({ description: "Finished." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`onboarding_incomplete`: a step is not done (`auth_me` says which)." })
  async finish(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.onboarding.finish(caller.accountId, user.id);
  }
}

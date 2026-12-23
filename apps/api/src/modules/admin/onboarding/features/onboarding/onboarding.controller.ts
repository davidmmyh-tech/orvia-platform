import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { AccountOnboardingDto, Onboarding, OnboardingSummaryDto } from "@/modules/core/onboarding/onboarding.module";

/** Staff watch onboarding and end it for an account whose owner is stuck (docs/features/onboarding.md). */
@ApiTags("admin-onboarding")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: staff admins only." })
@StaffOnly("admin")
@Controller()
export class StaffOnboardingController {
  constructor(private readonly onboarding: Onboarding) {}

  @Get("onboarding/summary")
  @ApiOperation({ operationId: "staffOnboarding_summary", summary: "Onboarding in numbers", description: "Accounts onboarding now and at which step, finished in the last 7 days, and the median time to finish." })
  @ApiDataResponse(OnboardingSummaryDto)
  summary(): Promise<OnboardingSummaryDto> {
    return this.onboarding.summary();
  }

  @Get("customer-accounts/:accountId/onboarding")
  @ApiOperation({ operationId: "staffAccounts_onboarding", summary: "An account's onboarding", description: "Whether it had to onboard, where it is, and when it ended." })
  @ApiDataResponse(AccountOnboardingDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  ofAccount(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<AccountOnboardingDto> {
    return this.onboarding.ofAccount(accountId);
  }

  @Post("customer-accounts/:accountId/onboarding/skip")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "staffAccounts_skipOnboarding", summary: "Skip an account's onboarding", description: "Ends it as if finished: the owner opens the dashboard as usual. Audited." })
  @ApiNoContentResponse({ description: "Skipped." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: the account is not onboarding." })
  async skip(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string): Promise<void> {
    await this.onboarding.skip(accountId, staff.id);
  }
}

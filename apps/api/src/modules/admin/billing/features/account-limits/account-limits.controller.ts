import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseEnumPipe, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { LimitFeature } from "@/generated/prisma/enums";
import { AccountLimitsDto, ClearLimitOverrideDto, CreditLedgerDto, Credits, Entitlements, Gifts, GiveGiftDto, RevokeGiftDto, SetLimitOverrideDto, SetTrialEndDto, Trials } from "@/modules/core/entitlements/entitlements.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";

const featurePipe = new ParseEnumPipe(LimitFeature, { exceptionFactory: () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Unknown feature", [{ field: "feature", rule: "invalid" }]) });

/** One account's trial, usage and limit overrides, on its admin page (trial-and-limits.md). Staff admins. */
@ApiTags("billing", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin; or `csrf_invalid`." })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
@StaffOnly("admin")
@Controller("customer-accounts/:accountId")
export class AccountLimitsController {
  constructor(
    private readonly entitlements: Entitlements,
    private readonly trials: Trials,
    private readonly credits: Credits,
    private readonly gifts: Gifts,
  ) {}

  @Post("gifts")
  @HttpCode(200)
  @ApiOperation({
    operationId: "customerAccounts_giveGift",
    summary: "Give the account a gift",
    description:
      "On top of its plan, for good: AI credits (into the balance that never expires), or storage in MB, people or workspaces (added to the plan's limit, whatever the plan). An account with no plan keeps the gift and uses it once it has one. The owner is told by email, with `message` if given. Recorded as `account.gift_given` with the reason.",
  })
  @ApiDataResponse(AccountLimitsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`feature`, `quantity`, `reason`, `message`)" })
  giveGift(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Body() body: GiveGiftDto): Promise<AccountLimitsDto> {
    return this.gifts.give(accountId, body, staff.id);
  }

  @Post("gifts/:giftId/revoke")
  @HttpCode(200)
  @ApiOperation({
    operationId: "customerAccounts_revokeGift",
    summary: "Take a gift back",
    description:
      "It no longer counts. Credits: what is left of it leaves the balance, never more than the balance holds. Storage, people and workspaces: the limit drops; nothing is deleted, and nothing more can be added until the account is back under its limit. The customer is not emailed. Recorded as `account.gift_revoked` with the reason; taking back one already taken back changes nothing.",
  })
  @ApiDataResponse(AccountLimitsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`reason`)" })
  revokeGift(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Param("giftId", ParseUUIDPipe) giftId: string, @Body() body: RevokeGiftDto): Promise<AccountLimitsDto> {
    return this.gifts.revoke(accountId, giftId, body.reason, staff.id);
  }

  @Get("credit-ledger")
  @ApiQuery({ name: "before", required: false, description: "The last entry id of the page before; omit for the newest." })
  @ApiOperation({ operationId: "customerAccounts_listCreditLedger", summary: "An account's credit ledger", description: "Read-only: every change to its AI credits (resets, packs bought or removed, spending), with the balances after it, newest first, 100 at a time." })
  @ApiDataResponse(CreditLedgerDto)
  ledger(@Param("accountId", ParseUUIDPipe) accountId: string, @Query("before", new ParseUUIDPipe({ optional: true })) before?: string): Promise<CreditLedgerDto> {
    return this.credits.ledger(accountId, before);
  }

  @Get("limits")
  @ApiOperation({ operationId: "customerAccounts_getLimits", summary: "An account's trial, usage and overrides", description: "Read-only: the trial (null if it never had one), where its limits come from with what is in use, its credit balances, staff overrides with their reasons, and add-ons bought." })
  @ApiDataResponse(AccountLimitsDto)
  get(@Param("accountId", ParseUUIDPipe) accountId: string): Promise<AccountLimitsDto> {
    return this.entitlements.forStaff(accountId);
  }

  @Put("trial-end")
  @ApiOperation({
    operationId: "customerAccounts_setTrialEnd",
    summary: "Move the trial's end",
    description: "Earlier or later, after its start; before now ends it at once. Only this account changes; its trial emails follow the new end. Recorded as `account.trial_end_changed` with the reason.",
  })
  @ApiDataResponse(AccountLimitsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`endsAt`: `afterStart`; `reason`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: the account never had a trial." })
  async setTrialEnd(@CurrentStaff() staff: AuthenticatedStaff, @Param("accountId", ParseUUIDPipe) accountId: string, @Body() body: SetTrialEndDto): Promise<AccountLimitsDto> {
    await this.trials.setEnd(accountId, body.endsAt, body.reason, staff.id);
    return this.entitlements.forStaff(accountId);
  }

  @Put("overrides/:feature")
  @ApiParam({ name: "feature", enum: LimitFeature, enumName: "LimitFeature" })
  @ApiOperation({
    operationId: "customerAccounts_setOverride",
    summary: "Override one limit",
    description: "Replaces the plan's limit for this feature (a number or unlimited) until cleared, whatever the plan; it never gives a plan to an account without one. Recorded as `account.limit_override_set` with the reason.",
  })
  @ApiDataResponse(AccountLimitsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`feature`, `limit.max`, `reason`)" })
  setOverride(
    @CurrentStaff() staff: AuthenticatedStaff,
    @Param("accountId", ParseUUIDPipe) accountId: string,
    @Param("feature", featurePipe) feature: LimitFeature,
    @Body() body: SetLimitOverrideDto,
  ): Promise<AccountLimitsDto> {
    return this.entitlements.setOverride(accountId, feature, body.limit, body.reason, staff.id);
  }

  @Delete("overrides/:feature")
  @HttpCode(200)
  @ApiParam({ name: "feature", enum: LimitFeature, enumName: "LimitFeature" })
  @ApiOperation({ operationId: "customerAccounts_clearOverride", summary: "Clear one override", description: "The plan's limit applies again. Recorded as `account.limit_override_cleared` with the reason; clearing one that is not set changes nothing." })
  @ApiDataResponse(AccountLimitsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`feature`, `reason`)" })
  clearOverride(
    @CurrentStaff() staff: AuthenticatedStaff,
    @Param("accountId", ParseUUIDPipe) accountId: string,
    @Param("feature", featurePipe) feature: LimitFeature,
    @Body() body: ClearLimitOverrideDto,
  ): Promise<AccountLimitsDto> {
    return this.entitlements.clearOverride(accountId, feature, body.reason, staff.id);
  }
}

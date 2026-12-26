import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountAccess, CurrentMember, type Membership } from "@/modules/core/accounts/accounts.module";
import { ChosenPlans, ChosenPlanStateDto } from "@/modules/core/billing/billing.module";
import { PlanChoiceDto } from "@/modules/core/packages/packages.module";

/** The plan the owner chose and has not paid for (customize-a-plan.md, Finish your plan). */
@ApiTags("billing")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (not the owner)." })
@Controller("accounts/:accountId/chosen-plan")
export class ChosenPlanController {
  constructor(private readonly chosen: ChosenPlans) {}

  @Get()
  @AccountAccess("owner")
  @ApiOperation({ operationId: "chosenPlan_get", summary: "The plan chosen and not paid for", description: "The owner only. Checked and priced again each time: null once the account has a plan, or when the choice cannot be bought any more." })
  @ApiDataResponse(ChosenPlanStateDto)
  async get(@CurrentMember() caller: Membership): Promise<ChosenPlanStateDto> {
    return { chosen: await this.chosen.get(caller.accountId) };
  }

  @Put()
  @AccountAccess("owner")
  @ApiOperation({ operationId: "chosenPlan_set", summary: "Keep a choice to finish later", description: "The owner only, while the account has no plan. Replaces the earlier choice; one per account, kept 30 days. Nothing is bought or reserved, and no price is taken from the request." })
  @ApiDataResponse(ChosenPlanStateDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`subscription_exists`; `package_unavailable`; `line_unavailable`: an extra this package is not sold with." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`add_ons_closed`, `sites_closed`: an extra was asked for while they are off; `forbidden` (not the owner)." })
  async set(@CurrentMember() caller: Membership, @Body() body: PlanChoiceDto): Promise<ChosenPlanStateDto> {
    return { chosen: await this.chosen.set(caller.accountId, body) };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @AccountAccess("owner")
  @ApiOperation({ operationId: "chosenPlan_clear", summary: "Forget the choice", description: "The owner only. Does nothing when there is none." })
  @ApiNoContentResponse({ description: "Nothing is kept." })
  clear(@CurrentMember() caller: Membership): Promise<void> {
    return this.chosen.clear(caller.accountId);
  }
}

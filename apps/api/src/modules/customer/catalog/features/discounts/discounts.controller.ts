import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { DiscountDto, DiscountInputDto, Discounts, DiscountsDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";

const notFound = "`not_found`: no such discount in this store.";
const invalid =
  "`validation_failed`: details name `code` (`required`, `invalid`), `name` (`required`: an automatic discount needs a name), `value` (`too_large`: over 100 percent; `currency_needed`), `minimumSubtotal` (`currency_needed`), `productIds` (`required`, `unknown`), `oncePerShopper` (`codes_only`), `startsOn` (`past`), `days` (`past`) or `discounts` (`too_many`).";

/**
 * A store's discounts in the dashboard (docs/features/commerce/discounts.md). Anyone in the
 * workspace manages them (owner, 2026-12-20). Every change writes an audit event.
 */
@ApiTags("discounts")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/discounts")
export class DiscountsController {
  constructor(
    private readonly discounts: Discounts,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "discounts_list", summary: "The store's discounts, newest first", description: "Each with its state worked out now (`scheduled`, `active`, `ended`, `used_up`) and its uses." })
  @ApiDataResponse(DiscountsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async list(@CurrentMember() caller: Membership): Promise<DiscountsDto> {
    await this.stores.assertOpen();
    return this.discounts.list(caller.workspaceId!);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "discounts_create", summary: "Add a discount", description: "A code or automatic, a percent or an amount, on the order or on products; from now or a day of the store's, for whole days or with no end." })
  @ApiDataResponse(DiscountDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: invalid })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`discount_code_taken\` (details: \`code\`), ${notSetUp}` })
  async create(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Body() body: DiscountInputDto): Promise<DiscountDto> {
    await this.stores.assertOpen();
    return this.discounts.create(caller.workspaceId!, body, user.id);
  }

  @Put(":discountId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "discounts_update", summary: "Change a discount", description: "Not once it ended. A start that has passed is kept when `startsOn` is left out. Orders that used it keep their own copy." })
  @ApiDataResponse(DiscountDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: invalid })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`discount_code_taken\`, \`discount_ended\`, ${notSetUp}` })
  async update(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("discountId", ParseUUIDPipe) discountId: string, @Body() body: DiscountInputDto): Promise<DiscountDto> {
    await this.stores.assertOpen();
    return this.discounts.update(caller.workspaceId!, discountId, body, user.id);
  }

  @Post(":discountId/end")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "discounts_end", summary: "End a discount now", description: "Nothing is deleted; orders that used it keep it. Ending one that ended answers it as it is." })
  @ApiDataResponse(DiscountDto, { status: 201 })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async end(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("discountId", ParseUUIDPipe) discountId: string): Promise<DiscountDto> {
    await this.stores.assertOpen();
    return this.discounts.end(caller.workspaceId!, discountId, user.id);
  }
}

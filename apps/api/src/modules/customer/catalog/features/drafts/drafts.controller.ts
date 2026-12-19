import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ApproveDraftDto, AskDraftsDto, ProductDraftDto, ProductDrafts, ProductDraftsDto, ProductDto, RedoDraftDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

/**
 * The Store manager in the dashboard (docs/features/commerce/store-manager.md): anyone in the
 * workspace says what a product is and gets a draft to review; nothing in the catalog changes
 * until they approve it, and approving never publishes.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog/drafts")
export class DraftsController {
  constructor(
    private readonly drafts: ProductDrafts,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_listDrafts", summary: "The Store manager's drafts not decided yet", description: "Running, waiting for an answer, or failed; newest first, of the last 30 days. Asked again while any is `queued` or `working`. A run nobody is working on after 10 minutes reads as `failed`." })
  @ApiDataResponse(ProductDraftsDto)
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async list(@CurrentMember() caller: Membership): Promise<ProductDraftsDto> {
    await this.stores.assertOpen();
    return { items: await this.drafts.list(caller.workspaceId!) };
  }

  @Get(":draftId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_getDraft", summary: "One draft" })
  @ApiDataResponse(ProductDraftDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership, @Param("draftId", ParseUUIDPipe) draftId: string): Promise<ProductDraftDto> {
    await this.stores.assertOpen();
    return this.drafts.get(caller.workspaceId!, draftId);
  }

  @Post()
  @WorkspaceAccess("member")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    operationId: "catalog_askDrafts",
    summary: "Ask the Store manager to prepare products",
    description:
      "One run per entry, up to 5, each its own charge in credits (known once it has ended; nothing is estimated). An entry is a new product, from the person's words and pictures, or one of the store's products to prepare. The Store manager looks at the first 4 pictures. It drafts the name, description, category, specs, options and picture descriptions; a price or a stock number is taken only when the person wrote that very number. Nothing in the catalog changes until the draft is approved.",
  })
  @ApiDataResponse(ProductDraftsDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `items.<n>.words` (`required`: a new product needs words or pictures), `items.<n>.fileIds` (`not_a_picture`), `items.<n>.productId` (`unknown`, `repeated`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`product_draft_open\`: a product named has a draft running or waiting for its answer. \`product_archived\`. \`brief_incomplete\`: the workspace's brief is not complete, and the Store manager writes from it. ${notSetUp}` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async ask(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: AskDraftsDto): Promise<ProductDraftsDto> {
    await this.stores.assertOpen();
    return { items: await this.drafts.ask(caller.workspaceId!, user.id, body) };
  }

  @Post(":draftId/redo")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ operationId: "catalog_redoDraft", summary: "Make one part of a draft again", description: "Its own run and charge. Only that part of the draft changes; if the run fails the draft stays as it was. A number in `note` counts as one the person wrote." })
  @ApiDataResponse(ProductDraftDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no draft with this id waiting for an answer here (not made yet, running, or decided)." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`brief_incomplete\`. ${notSetUp}` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async redo(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("draftId", ParseUUIDPipe) draftId: string, @Body() body: RedoDraftDto): Promise<ProductDraftDto> {
    await this.stores.assertOpen();
    return this.drafts.redo(caller.workspaceId!, user.id, draftId, body);
  }

  @Post(":draftId/approve")
  @HttpCode(200)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "catalog_approveDraft",
    summary: "Approve a draft: the product is made, or changed",
    description:
      "A new product is added as a draft product; one that exists gets the draft's texts, pictures, category and specs, and a price, a stock number and options only where it has none. A proposed new category or spec is created unless left out here. Nothing is published. If a step is refused the draft is open again, and what was applied stays on the product it now names.",
  })
  @ApiDataResponse(ProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no draft with this id waiting for an answer here." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: the catalog refused a step, with its own details (for example the store has as many specs or categories as it takes)." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`product_archived\`, \`product_published\` (the change would leave a product on the store without something it needs). ${notSetUp}` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async approve(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("draftId", ParseUUIDPipe) draftId: string, @Body() body: ApproveDraftDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.drafts.approve(caller.workspaceId!, user.id, draftId, body);
  }

  @Post(":draftId/discard")
  @HttpCode(204)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_discardDraft", summary: "Discard a draft", description: "Nothing in the catalog changes. Also how a failed one is put away. Refused while it runs." })
  @ApiNoContentResponse({ description: "Discarded." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no undecided draft with this id here, or it is running." })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async discard(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("draftId", ParseUUIDPipe) draftId: string): Promise<void> {
    await this.stores.assertOpen();
    await this.drafts.discard(caller.workspaceId!, user.id, draftId);
  }
}

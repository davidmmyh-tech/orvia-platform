import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { CreateStorePageDto, PageRunDto, PageRuns, PageRunStateDto, PublishStorePageDto, SavedPageDraftDto, SavePageDraftDto, SaveStorePageDto, StartPageRunDto, StorePageDto, StorePages, StorePagesDto } from "@/modules/core/pages/pages.module";
import { Stores } from "@/modules/core/sites/sites.module";

const readRefusals = "`sites_closed` (flag `sites` off), `site_pages_closed` (flag `site_pages` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals =
  "`sites_closed`, `site_pages_closed`, `forbidden` (a member: only the owner and admins change pages), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const notFound = "`not_found`: no such page in this store.";
const notSetUp = "`store_not_set_up`: the store has no address yet.";
const changed = "`page_changed`: someone else saved the page since it was read; it is read again.";

/**
 * A store's custom pages in the dashboard (docs/features/sites/custom-pages.md): anyone who can
 * open the workspace reads them; the account's owner and admins write and publish them.
 */
@ApiTags("pages")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store/pages")
export class StorePagesController {
  constructor(
    private readonly stores: Stores,
    private readonly pages: StorePages,
    private readonly runs: PageRuns,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "pages_list", summary: "The store's custom pages", description: "Newest first, each with its state worked out now." })
  @ApiDataResponse(StorePagesDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async list(@CurrentMember() caller: Membership): Promise<StorePagesDto> {
    await this.open();
    return { ...(await this.pages.list(caller.workspaceId!)), canEdit: manages(caller.role) };
  }

  @Post()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "pages_create", summary: "Add a custom page", description: "An empty draft. Its address is made from the English title, or `page`, and can be changed until the page is first published." })
  @ApiDataResponse(StorePageDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `title` (`required`), `campaignId` (`required`, `campaign_pages_only`, `unknown`), `pages` (`too_many`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async create(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Body() body: CreateStorePageDto): Promise<StorePageDto> {
    await this.open();
    return { ...(await this.pages.create(caller.workspaceId!, body, user.id)), canEdit: true };
  }

  @Get(":pageId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "pages_get", summary: "One custom page, with its draft", description: "The draft as the editor opens it, per language." })
  @ApiDataResponse(StorePageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async get(@CurrentMember() caller: Membership, @Param("pageId", ParseUUIDPipe) pageId: string): Promise<StorePageDto> {
    await this.open();
    return { ...(await this.pages.get(caller.workspaceId!, pageId)), canEdit: manages(caller.role) };
  }

  @Patch(":pageId")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "pages_save", summary: "Change a page's title, description, address, menu or listing", description: "Applies at once, on a public page too: only the content waits for publishing. What is left out stays." })
  @ApiDataResponse(StorePageDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: "`validation_failed`: `title` (`required`, `required_while_published`), `slug` (`invalid`, `taken`, `fixed`: the page has been public), `inMenu` (`too_many`)",
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async save(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string, @Body() body: SaveStorePageDto): Promise<StorePageDto> {
    await this.open();
    return { ...(await this.pages.save(caller.workspaceId!, pageId, body, user.id)), canEdit: true };
  }

  @Put(":pageId/draft")
  @WorkspaceAccess("admin")
  // Sent as the person edits, a little after each pause; the limit only stops a runaway client.
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    operationId: "pages_saveDraft",
    summary: "Save one language of a page's draft",
    description: "The HTML and CSS are read into a tree of what a page may hold; everything else is left out and named in `removed`. Visitors see nothing of it until the page is published.",
  })
  @ApiDataResponse(SavedPageDraftDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: "`validation_failed`: `html` (`too_long`, `too_many_nodes`, `too_deep`, `too_many_pictures`, `too_many_blocks`, `unreadable`, or `not_a_video`: a video block names a file that is no ready video of this workspace), `language` (`not_a_store_language`)",
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `${changed} Or ${notSetUp}` })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async saveDraft(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string, @Body() body: SavePageDraftDto): Promise<SavedPageDraftDto> {
    await this.open();
    return this.pages.saveDraft(caller.workspaceId!, pageId, body, user.id);
  }

  @Post(":pageId/publish")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "pages_publish", summary: "Show the draft to visitors", description: "The draft becomes the page, if it is still the one the person looked at (`revision`). On a store that is not public the page waits with it." })
  @ApiDataResponse(StorePageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`page_not_ready\` (details: \`title\`, \`body\`), ${changed} Or ${notSetUp}` })
  async publish(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string, @Body() body: PublishStorePageDto): Promise<StorePageDto> {
    await this.open();
    return { ...(await this.pages.publish(caller.workspaceId!, pageId, body.revision, user.id)), canEdit: true };
  }

  @Post(":pageId/unpublish")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "pages_unpublish", summary: "Take a page off the store", description: "Its address answers \"not found\"; the draft stays. A page that is not public answers as it is." })
  @ApiDataResponse(StorePageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async unpublish(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string): Promise<StorePageDto> {
    await this.open();
    return { ...(await this.pages.unpublish(caller.workspaceId!, pageId, user.id)), canEdit: true };
  }

  @Get(":pageId/run")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "pages_run", summary: "The Web designer's last run on a page", description: "Asked again while it is `queued` or `working`. A run nobody is working on after 10 minutes reads as `failed`." })
  @ApiDataResponse(PageRunStateDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async run(@CurrentMember() caller: Membership, @Param("pageId", ParseUUIDPipe) pageId: string): Promise<PageRunStateDto> {
    await this.open();
    return { latest: await this.runs.latest(caller.workspaceId!, pageId) };
  }

  @Post(":pageId/run")
  @WorkspaceAccess("admin")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    operationId: "pages_ask",
    summary: "Ask the Web designer to write the page",
    description:
      "Starts one run: the page is written from the brief, its campaign and the person's note, in every language of the store and in its template's look. A page that has content is written again with the note. What comes back becomes the draft; a public page keeps showing what was published. It uses AI credits: what it took is on the run once it has ended. What only the run can meet (`credits_exhausted`, `plan_required`, `ai_unavailable`) ends it as `failed` with that key.",
  })
  @ApiDataResponse(PageRunDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `note` too long" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`brief_incomplete\`, \`page_run_going\` (one run at a time per page), or ${notSetUp}` })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async ask(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string, @Body() body: StartPageRunDto): Promise<PageRunDto> {
    await this.open();
    return this.runs.start(caller.workspaceId!, pageId, user.id, body);
  }

  @Post(":pageId/run/undo")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "pages_undoRun", summary: "Put back the draft the Web designer replaced", description: "While the run says `canUndo`: the page was not saved since." })
  @ApiDataResponse(StorePageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such page, or nothing to put back" })
  @ApiConflictResponse({ type: ErrorResponse, description: `${changed} Or ${notSetUp}` })
  async undo(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string): Promise<StorePageDto> {
    await this.open();
    await this.runs.undo(caller.workspaceId!, pageId, user.id);
    return { ...(await this.pages.get(caller.workspaceId!, pageId)), canEdit: true };
  }

  @Delete(":pageId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "pages_delete", summary: "Delete a page", description: "For good, its draft too. A public one is taken off the store." })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async remove(@CurrentMember() caller: Membership, @CurrentUser() user: AuthenticatedUser, @Param("pageId", ParseUUIDPipe) pageId: string): Promise<void> {
    await this.open();
    await this.pages.remove(caller.workspaceId!, pageId, user.id);
  }

  private async open(): Promise<void> {
    await this.stores.assertOpen();
    await this.pages.assertOpen();
  }
}

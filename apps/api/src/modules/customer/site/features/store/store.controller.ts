import { Body, Controller, Get, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiQuery, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { SaveStoreDto, SlugCheckDto, StoreDto, Stores } from "@/modules/core/sites/sites.module";

const readRefusals = "`sites_closed` (flag `sites` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals = "`sites_closed` (flag `sites` off), `forbidden` (a member: only the owner and admins change the store's facts), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * A workspace's store in the dashboard (docs/features/sites/store.md). Anyone who can open the
 * workspace reads it; the account's owner and admins set it up and change its facts.
 */
@ApiTags("store")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/store")
export class StoreController {
  constructor(private readonly stores: Stores) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "store_get",
    summary: "The workspace's store",
    description: "Every workspace has one. Its facts (null until set up), its state, whether it may be published and what stands in the way, and what to offer in the set-up form. Building is free on any plan, on the trial and with no plan.",
  })
  @ApiDataResponse(StoreDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<StoreDto> {
    await this.stores.assertOpen();
    return { ...(await this.stores.forWorkspace(caller.workspaceId!)), canEdit: manages(caller.role) };
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "store_save",
    summary: "Save the store's address, country and languages",
    description: "The set-up the first time, a change after. The address is the store's while it exists; one it gives up stays out of other accounts' reach for 90 days.",
  })
  @ApiDataResponse(StoreDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `slug` (`invalid`, `too_short`, `too_long`, `reserved`), `country`, `languages` or `defaultLanguage` (`one_of_languages`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`slug_taken`: another store has the address, or it is held for another account." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveStoreDto): Promise<StoreDto> {
    await this.stores.assertOpen();
    return { ...(await this.stores.save(caller.workspaceId!, body, user.id)), canEdit: true };
  }

  @Get("slug-check")
  @WorkspaceAccess("admin")
  // Asked while the person types; the limit only stops someone listing which addresses exist.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiQuery({ name: "slug", required: true })
  @ApiOperation({ operationId: "store_checkSlug", summary: "Whether the store could take an address", description: "For the form, before saving: `problem` says why not (`invalid`, `too_short`, `too_long`, `reserved`, `taken`). Saving checks again." })
  @ApiDataResponse(SlugCheckDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async check(@CurrentMember() caller: Membership, @Query("slug") slug?: string): Promise<SlugCheckDto> {
    await this.stores.assertOpen();
    return this.stores.slugCheck(caller.workspaceId!, typeof slug === "string" ? slug : "");
  }
}

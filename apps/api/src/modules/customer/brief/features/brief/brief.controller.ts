import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { AiRunner } from "@/modules/core/ai/ai.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { BriefAudienceDto, BriefBusinessDto, BriefChannelsDto, BriefDto, BriefGoalsDto, BriefProductDto, BriefProductInputDto, BriefRulesDto, Briefs, BriefVoiceDto } from "@/modules/core/brief/brief.module";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";

const readRefusals = "`brief_closed` (flag `workspace_brief` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals =
  "`brief_closed` (flag `workspace_brief` off), `plan_required` (no plan: the account is read-only), `forbidden` (a member: only the owner and admins edit), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * The workspace brief (docs/features/workspace-brief.md). Anyone who can open the workspace reads
 * it; the account's owner and admins edit it, a section at a time.
 */
@ApiTags("brief")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/brief")
export class BriefController {
  constructor(
    private readonly briefs: Briefs,
    private readonly entitlements: Entitlements,
    private readonly runner: AiRunner,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "brief_get", summary: "The workspace's brief", description: "Every section (null until first saved), the products, which sections are done, and whether the caller may edit." })
  @ApiDataResponse(BriefDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership): Promise<BriefDto> {
    await this.briefs.assertOpen();
    const [brief, available] = await Promise.all([this.briefs.get(caller.workspaceId!), this.runner.available()]);
    return { ...brief, canEdit: manages(caller.role), draft: available ? "open" : "unavailable" };
  }

  @Put("business")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_saveBusiness", summary: "Save the business section", description: "Replaces the section. Changes new work only." })
  @ApiDataResponse(BriefDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveBusiness(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefBusinessDto): Promise<BriefDto> {
    await this.assertCanWrite(caller);
    await this.briefs.saveBusiness(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Put("audience")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_saveAudience", summary: "Save the audience section", description: "Replaces the section. Arabic content (`ar` or `both`) names its dialect." })
  @ApiDataResponse(BriefDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `dialect` (`needed_for_arabic`, `only_for_arabic`) among the usual field rules." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveAudience(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefAudienceDto): Promise<BriefDto> {
    await this.assertCanWrite(caller);
    await this.briefs.saveAudience(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Put("voice")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_saveVoice", summary: "Save the voice section", description: "Replaces the section: 2 or 3 tones, words to use and avoid, emoji, an optional sample." })
  @ApiDataResponse(BriefDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveVoice(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefVoiceDto): Promise<BriefDto> {
    await this.assertCanWrite(caller);
    await this.briefs.saveVoice(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Put("goals")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_saveGoals", summary: "Save the goals section", description: "Replaces the section: the main goal now and the seasons that matter." })
  @ApiDataResponse(BriefDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveGoals(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefGoalsDto): Promise<BriefDto> {
    await this.assertCanWrite(caller);
    await this.briefs.saveGoals(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Put("channels")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_saveChannels", summary: "Save the channels section", description: "Replaces the list. Each channel once, except `other`." })
  @ApiDataResponse(BriefDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `items.<n>.channel` (`repeated`) among the usual field rules." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveChannels(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefChannelsDto): Promise<BriefDto> {
    await this.assertCanWrite(caller);
    await this.briefs.saveChannels(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Put("rules")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_saveRules", summary: "Save the rules section", description: "Replaces the section: things never to say, competitors, and what the business does differently." })
  @ApiDataResponse(BriefDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveRules(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefRulesDto): Promise<BriefDto> {
    await this.assertCanWrite(caller);
    await this.briefs.saveRules(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Post("products")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_addProduct", summary: "Add a product or service", description: "At most 50 per workspace." })
  @ApiDataResponse(BriefProductDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `link` (`isUrl`: http or https only) among the usual field rules." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: "`brief_products_full`" })
  async addProduct(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BriefProductInputDto): Promise<BriefProductDto> {
    await this.assertCanWrite(caller);
    return this.briefs.addProduct(caller.workspaceId!, user.id, body);
  }

  @Put("products/:productId")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_updateProduct", summary: "Change a product or service", description: "Replaces it." })
  @ApiDataResponse(BriefProductDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such product in this workspace's brief." })
  async updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMember() caller: Membership,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Body() body: BriefProductInputDto,
  ): Promise<BriefProductDto> {
    await this.assertCanWrite(caller);
    return this.briefs.updateProduct(caller.workspaceId!, user.id, productId, body);
  }

  @Delete("products/:productId")
  @HttpCode(204)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brief_removeProduct", summary: "Remove a product or service", description: "Removing the last one makes the brief incomplete again." })
  @ApiNoContentResponse({ description: "Removed." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such product in this workspace's brief." })
  async removeProduct(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<void> {
    await this.assertCanWrite(caller);
    await this.briefs.removeProduct(caller.workspaceId!, user.id, productId);
  }

  private async assertCanWrite(caller: Membership): Promise<void> {
    await this.briefs.assertOpen();
    await this.entitlements.assertPlan(caller.accountId);
  }
}

import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { SOCIAL_CHANNELS, type SocialChannel } from "@/infra/providers/social/social.port";
import { CurrentMember, type Membership, WhenLocked, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChooseSocialOptionDto, SetTiktokChoicesDto, SocialAccountDto, SocialAccounts, SocialAccountsDto, SocialConnectionDto, SocialSignInDto, TiktokOptionsDto } from "@/modules/core/social/social.module";

/** A channel from a path, or `not_found`. */
function channelOf(value: string): SocialChannel {
  if (!(SOCIAL_CHANNELS as readonly string[]).includes(value)) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such channel");
  return value as SocialChannel;
}

const channelParam = ApiParam({ name: "channel", enum: SOCIAL_CHANNELS, enumName: "PostChannel" });
const closed = ApiForbiddenResponse({ type: ErrorResponse, description: "`social_closed` (flag `social_publishing` off, or no provider configured), `forbidden` (a member), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`." });
const down = ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`social_unavailable`: the social provider did not answer; nothing changed." });

/**
 * A workspace's social accounts (docs/features/social-publishing.md): one per channel. Members
 * see them; the owner and admins connect, choose and disconnect.
 */
@ApiTags("social")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/social/accounts")
export class SocialAccountsController {
  constructor(private readonly accounts: SocialAccounts) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "socialAccounts_list", summary: "The workspace's connected social accounts", description: "At most one per channel, and whether publishing is on. Answered while it is off too." })
  @ApiDataResponse(SocialAccountsDto)
  async list(@CurrentMember() caller: Membership): Promise<SocialAccountsDto> {
    const [open, accounts] = await Promise.all([this.accounts.isOpen(), this.accounts.list(caller.workspaceId!)]);
    return { open, accounts };
  }

  @Get("tiktok/options")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "socialAccounts_tiktokOptions", summary: "Who may see a TikTok post", description: "The audiences the connected TikTok account allows, read from TikTok through the provider." })
  @ApiDataResponse(TiktokOptionsDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no TikTok account is connected." })
  @closed
  @down
  tiktokOptions(@CurrentMember() caller: Membership): Promise<TiktokOptionsDto> {
    return this.accounts.tiktokOptions(caller.workspaceId!);
  }

  @Put("tiktok/choices")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "socialAccounts_setTiktokChoices", summary: "Choose who may see TikTok posts", description: "Made once and sent with every TikTok post; no TikTok post goes out before. Recorded as `social_account.choices_set`." })
  @ApiDataResponse(SocialAccountDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `audience` is not one the account allows, or `agreed` is not true." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no TikTok account is connected." })
  @closed
  @down
  setTiktokChoices(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SetTiktokChoicesDto): Promise<SocialAccountDto> {
    return this.accounts.setTiktokChoices(caller.workspaceId!, { audience: body.audience, allowComments: body.allowComments }, user.id);
  }

  @Post(":channel/connect")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @channelParam
  @ApiOperation({ operationId: "socialAccounts_connect", summary: "Start connecting a channel's account", description: "Answers the channel's own sign-in address. The person signs in there and comes back to the channels page, which reads the connection. Connecting a channel that has an account replaces it." })
  @ApiDataResponse(SocialSignInDto)
  @closed
  @down
  connect(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("channel") channel: string): Promise<SocialSignInDto> {
    return this.accounts.connect(caller.workspaceId!, channelOf(channel), user.id);
  }

  @Get(":channel/connection")
  @WorkspaceAccess("admin")
  @channelParam
  @ApiOperation({ operationId: "socialAccounts_connection", summary: "Where connecting a channel stands", description: "`connected`: the account is kept (recorded as `social_account.connected`). `awaiting_choice`: one sign-in reaches several places and one of `options` must be chosen. `none`: nothing was started, or it ended." })
  @ApiDataResponse(SocialConnectionDto)
  @closed
  @down
  connection(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("channel") channel: string): Promise<SocialConnectionDto> {
    return this.accounts.connection(caller.workspaceId!, channelOf(channel), user.id);
  }

  @Post(":channel/connection/choose")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @channelParam
  @ApiOperation({ operationId: "socialAccounts_choose", summary: "Choose the Page or profile to connect", description: "Ends a connection that is `awaiting_choice` with one of its options: a Facebook Page, a LinkedIn profile or company page." })
  @ApiDataResponse(SocialConnectionDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`social_no_connection`: no connection is waiting on this channel (it ended, or an hour passed)." })
  @closed
  @down
  choose(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("channel") channel: string, @Body() body: ChooseSocialOptionDto): Promise<SocialConnectionDto> {
    return this.accounts.choose(caller.workspaceId!, channelOf(channel), body.optionId, user.id);
  }

  @Delete(":channel")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("admin")
  @WhenLocked()
  @channelParam
  @ApiOperation({ operationId: "socialAccounts_disconnect", summary: "Disconnect a channel's account", description: "Removes it here and at the provider. Its posts stay on the calendar and are not sent. Works while publishing is off. Recorded as `social_account.disconnected`." })
  @ApiNoContentResponse({ description: "Disconnected." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the channel has no account." })
  @down
  disconnect(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("channel") channel: string): Promise<void> {
    return this.accounts.disconnect(caller.workspaceId!, channelOf(channel), user.id);
  }
}

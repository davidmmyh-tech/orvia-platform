import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiExtraModels, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChatSettings, ChatSettingsDto, ChatSpanDto, SaveChatSettingsDto, StoreMessages } from "@/modules/core/inbox/inbox.module";

const notSetUp = "`store_not_set_up`: the workspace has no store yet.";

/**
 * A store's live chat switch and hours (docs/features/sites/messages.md): read by anyone in the
 * workspace, changed by the owner and admins, audited. A change shows on the store's pages at once.
 */
@ApiTags("store-messages")
@ApiCookieAuth("orvistra_customer_session")
@ApiExtraModels(ChatSpanDto)
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chat-settings")
export class ChatSettingsController {
  constructor(
    private readonly settings: ChatSettings,
    private readonly messages: StoreMessages,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chatSettings_get", summary: "The store's chat switch and hours", description: "Off, Sunday to Thursday 10:00 to 18:00, until someone saves them. The hours are in the store's time zone." })
  @ApiDataResponse(ChatSettingsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`store_messages_closed` (flag `store_messages` off), or the workspace refusals." })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async get(@CurrentMember() caller: Membership): Promise<ChatSettingsDto> {
    await this.messages.assertOpen();
    return this.settings.read(caller.workspaceId!);
  }

  @Put()
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "chatSettings_save", summary: "Switch the store's chat on or off, and set its hours", description: "The owner and admins. Per weekday, up to two spans in order. Audited as `store.chat_settings_changed`; saving what is there changes nothing." })
  @ApiDataResponse(ChatSettingsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`hours` with `invalid`: a span ending before it starts, overlapping, more than two a day, or a time not `HH:mm`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (a member), `store_messages_closed`, `workspace_locked`, or the workspace refusals." })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  async save(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SaveChatSettingsDto): Promise<ChatSettingsDto> {
    await this.messages.assertOpen();
    return this.settings.save(caller.workspaceId!, body, user.id);
  }
}

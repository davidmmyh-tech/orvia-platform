import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ListStoreMessagesQuery, SetStoreMessageStatusDto, StoreMessageDto, StoreMessages, StoreMessagesPageDto, StoreMessagesUnreadDto } from "@/modules/core/inbox/inbox.module";

const readRefusals = "`store_messages_closed` (flag `store_messages` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals = "`store_messages_closed` (flag `store_messages` off), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const notSetUp = "`store_not_set_up`: the workspace has no store yet.";

/**
 * A store's messages from shoppers in the dashboard (docs/features/sites/messages.md). Anyone in the
 * workspace reads them and marks them read or done; the merchant answers outside Orvistra.
 */
@ApiTags("store-messages")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/messages")
export class StoreMessagesController {
  constructor(private readonly messages: StoreMessages) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "storeMessages_list", summary: "The store's messages, the newest first", description: "Thirty a page: open ones (new and read) by default, or done ones; of one kind or all. With how many are not opened yet." })
  @ApiDataResponse(StoreMessagesPageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  list(@CurrentMember() caller: Membership, @Query() query: ListStoreMessagesQuery): Promise<StoreMessagesPageDto> {
    return this.messages.list(caller.workspaceId!, query);
  }

  @Get("unread")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "storeMessages_unread", summary: "How many of the store's messages are not opened yet", description: "For the count beside the side menu's Messages link. Zero for a workspace with no store." })
  @ApiDataResponse(StoreMessagesUnreadDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async unread(@CurrentMember() caller: Membership): Promise<StoreMessagesUnreadDto> {
    return this.messages.unread(caller.workspaceId!);
  }

  @Patch(":messageId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "storeMessages_setStatus", summary: "Mark a message new, read or done", description: "Setting the status it has changes nothing." })
  @ApiDataResponse(StoreMessageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`status`)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_message_not_found`: no such message in this store." })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  setStatus(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("messageId", ParseUUIDPipe) messageId: string, @Body() body: SetStoreMessageStatusDto): Promise<StoreMessageDto> {
    return this.messages.setStatus(caller.workspaceId!, messageId, body.status, user.id);
  }
}

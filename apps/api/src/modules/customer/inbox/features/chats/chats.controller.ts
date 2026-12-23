import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiConsumes, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnsupportedMediaTypeResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { type UploadedBytes, UploadInterceptor } from "@/modules/core/files/files.module";
import { chatLineBody, ReplyChatDto, SetChatStatusDto, StoreChatDto, StoreChats, StoreChatsDto } from "@/modules/core/inbox/inbox.module";

const readRefusals = "`store_messages_closed` (flag `store_messages` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`.";
const writeRefusals = "`store_messages_closed` (flag `store_messages` off), `workspace_locked`, or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";
const notSetUp = "`store_not_set_up`: the workspace has no store yet.";

/**
 * A store's live chats in the dashboard (docs/features/sites/messages.md). Anyone in the workspace
 * reads and answers them, with words, a picture or both; the shopper's browser hears at once.
 */
@ApiTags("store-messages")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/chats")
export class StoreChatsController {
  constructor(private readonly chats: StoreChats) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "storeChats_list", summary: "The store's chats", description: "Open ones first: the unanswered (5 minutes or more) first, the longest wait first, then the latest line first; the 50 most recent closed ones after." })
  @ApiDataResponse(StoreChatsDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  list(@CurrentMember() caller: Membership): Promise<StoreChatsDto> {
    return this.chats.list(caller.workspaceId!);
  }

  @Get(":chatId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "storeChats_open", summary: "One chat with its lines", description: "Opening it marks it read for the workspace, so its count goes." })
  @ApiDataResponse(StoreChatDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  open(@CurrentMember() caller: Membership, @Param("chatId", ParseUUIDPipe) chatId: string): Promise<StoreChatDto> {
    return this.chats.open(caller.workspaceId!, chatId);
  }

  @Post(":chatId/lines")
  @WorkspaceAccess("member")
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody(chatLineBody())
  @ApiOperation({ operationId: "storeChats_reply", summary: "Answer a chat", description: "Words, a picture or both, as the person signed in. The wait ends and the shopper's browser hears at once." })
  @ApiDataResponse(StoreChatDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`body`: too long, or `required` with no picture)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`store_chat_closed\`, or ${notSetUp}` })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: "`file_too_large`" })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: "`file_type_unsupported`" })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  reply(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("chatId", ParseUUIDPipe) chatId: string, @Body() body: ReplyChatDto, @UploadedFile() file: UploadedBytes | undefined): Promise<StoreChatDto> {
    return this.chats.reply(caller.workspaceId!, chatId, { body: body.body, picture: file?.buffer }, user.id);
  }

  @Patch(":chatId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "storeChats_setStatus", summary: "Close a chat", description: "The shopper's bubble starts a new chat next time. Closing a closed chat changes nothing." })
  @ApiDataResponse(StoreChatDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_chat_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  setStatus(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("chatId", ParseUUIDPipe) chatId: string, @Body() body: SetChatStatusDto): Promise<StoreChatDto> {
    return this.chats.setStatus(caller.workspaceId!, chatId, body.status, user.id);
  }
}

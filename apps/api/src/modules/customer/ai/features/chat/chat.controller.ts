import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Res } from "@nestjs/common";
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import type { Response } from "express";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChatConversationDetailDto, ChatConversationDto, ChatEvent, ChatListDto, ChatMessageDto, Chats, ChatPreparingEventDto, ChatReadingEventDto, ChatTextEventDto, ListChatsQueryDto, RenameChatDto, SendChatMessageDto } from "@/modules/core/ai/ai.module";

const pictureRefusals = " With `fileIds`: `validation_failed` (one is not a picture of this workspace), `chat_pictures_unsupported` (409: the model in use reads no pictures).";

const writeRefusals =
  "`ai_chat_closed` (flag `ai_chat` off), `brief_incomplete` (a reply: the workspace is not prepared), `plan_required` (a reply: no plan and no credits bought or given), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/** The workspace's Team chats (docs/features/ai-and-chat.md, Chats): the list, a chat's messages and the streamed reply. Everyone who can open the workspace. */
@ApiTags("chat")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiExtraModels(ChatReadingEventDto, ChatPreparingEventDto, ChatTextEventDto, ChatMessageDto)
@Controller("workspaces/:workspaceId/chat/conversations")
export class ChatController {
  constructor(
    private readonly chats: Chats,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ChatController.name);
  }

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_list", summary: "The workspace's chats", description: "Newest first, by the last message, 30 a page. `q` keeps those whose name has every word." })
  @ApiDataResponse(ChatListDto)
  list(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Query() query: ListChatsQueryDto): Promise<ChatListDto> {
    return this.chats.list(caller, user.id, query);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_start", summary: "Start a chat with its first message", description: `A chat about nothing in particular; ask for the reply next (\`chat_reply\`). Refused: ${writeRefusals}${pictureRefusals}` })
  @ApiDataResponse(ChatConversationDetailDto, { status: HttpStatus.CREATED })
  start(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SendChatMessageDto): Promise<ChatConversationDetailDto> {
    return this.chats.start(caller, user.id, body.content, body.fileIds);
  }

  @Patch(":conversationId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_rename", summary: "Rename a chat", description: "Who started it, or the account's owner and admins. A campaign's chat is named after its campaign." })
  @ApiDataResponse(ChatConversationDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not who started it, nor an owner or admin; or a campaign's chat." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  rename(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Body() body: RenameChatDto): Promise<ChatConversationDto> {
    return this.chats.rename(caller, user.id, conversationId, body.title);
  }

  @Delete(":conversationId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_delete", summary: "Delete a chat", description: "With its messages; what the team made from it stays. Who started it, or the account's owner and admins. A campaign's chat goes with its campaign." })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not who started it, nor an owner or admin; or a campaign's chat." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<void> {
    await this.chats.remove(caller, user.id, conversationId);
  }

  @Get(":conversationId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_get", summary: "A chat with its messages", description: "Messages oldest first; replies with the credits each used and the caller's own rating." })
  @ApiDataResponse(ChatConversationDetailDto)
  get(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<ChatConversationDetailDto> {
    return this.chats.get(caller, conversationId, user.id);
  }

  @Post(":conversationId/messages")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_send", summary: "Send a message", description: `Saves it; ask for the reply next (\`chat_reply\`). Refused: ${writeRefusals}${pictureRefusals}` })
  @ApiDataResponse(ChatMessageDto, { status: HttpStatus.CREATED })
  send(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Body() body: SendChatMessageDto): Promise<ChatMessageDto> {
    return this.chats.send(caller, user.id, conversationId, body.content, body.fileIds);
  }

  @Post(":conversationId/stop")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_stopReply",
    summary: "Stop the reply being written",
    description: "Whoever asked for it, and from any page: closing the page that asked does not stop it. What was written so far is saved as `stopped` and charged; the stream still open for it, if any, ends with its `done` event. Nothing happens when no reply is being written. It is heard within about a second.",
  })
  @ApiNoContentResponse({ description: "Stopped, or none was being written." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async stop(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<void> {
    await this.chats.stop(caller, user.id, conversationId);
  }

  @Post(":conversationId/reply")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_reply",
    summary: "Stream the reply to the last message",
    description:
      "Server-sent events: `reading` events (`{ reads }`, what it reads and what it looks for there, while the Team chat reads the workspace before it answers: up to four rounds, each charged), `text` events (`{ text }`, the reply as it is written), `preparing` events (`{ what, kind }`, once the work it proposes is being written, one for each part of it, or written again because part of it could not be read: one more charged call at most), then one `done` event with the saved reply (`ChatMessageDto`: its status and the credits it used), and the stream ends. " +
      "The model reads the pictures of the latest message that has any (a smaller copy of each, ai-and-chat.md, Pictures); the hold covers them. " +
      "The reply belongs to the chat: closing the connection does not stop it, and it is saved when it is done (`chat_get` says `replying` meanwhile). `chat_stopReply` stops it: what was written is saved as `stopped` and charged. A provider failure saves it as `failed`, charged nothing. " +
      "A message written while it runs is not read by it and stays the last of the chat, so a reply to that one can be asked for next. " +
      `Refused before the stream, as JSON: ${writeRefusals} Also \`credits_exhausted\` (403), \`ai_unavailable\` (503), \`chat_reply_running\` and \`chat_nothing_to_answer\` (409).`,
  })
  @ApiOkResponse({
    description: "The stream. Each event's data is JSON.",
    content: { "text/event-stream": { schema: { oneOf: [{ $ref: getSchemaPath(ChatReadingEventDto) }, { $ref: getSchemaPath(ChatPreparingEventDto) }, { $ref: getSchemaPath(ChatTextEventDto) }, { $ref: getSchemaPath(ChatMessageDto) }] } } },
  })
  @ApiConflictResponse({ type: ErrorResponse, description: "`chat_reply_running` (one reply at a time), `chat_nothing_to_answer` (the last message is a reply), `brief_incomplete` (the workspace is not prepared)." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: no AI provider is configured, or staff have not set the AI prices." })
  async reply(@CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Res() res: Response): Promise<void> {
    // Refusals throw here, before any byte is sent, and go out as JSON errors.
    const started = await this.chats.reply(caller, conversationId);
    res.status(HttpStatus.OK);
    res.setHeader("content-type", "text/event-stream; charset=utf-8");
    res.setHeader("cache-control", "no-cache, no-transform");
    res.setHeader("x-accel-buffering", "no");
    res.flushHeaders();
    // The page may be closed at any moment: the reply is written to its end all the same, and only not told here.
    const send = (event: string, data: unknown) => {
      if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    try {
      const message = await started.run(
        (text) => send("text", { text }),
        (reads) => send("reading", { reads }),
        (kind) => send("preparing", { what: "work", kind }),
      );
      send("done", message);
    } catch (err) {
      // Too late for a JSON error: the stream ends without `done`, and the page reads the chat as it is.
      this.logger.error({ event: ChatEvent.replyNotSaved, conversationId, err }, "A reply was not saved");
    }
    res.end();
  }
}

import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Res } from "@nestjs/common";
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ChatConversationDetailDto, ChatConversationDto, ChatListDto, ChatMessageDto, Chats, ChatTextEventDto, SendChatMessageDto } from "@/modules/core/ai/ai.module";

const pictureRefusals = " With `fileIds`: `validation_failed` (one is not a picture of this workspace), `chat_pictures_unsupported` (409: the model in use reads no pictures).";

const writeRefusals =
  "`ai_chat_closed` (flag `ai_chat` off), `plan_required` (a reply: no plan and no credits bought or given), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/** The workspace chat (docs/features/ai-and-chat.md). Everyone who can open the workspace. */
@ApiTags("chat")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiExtraModels(ChatTextEventDto, ChatMessageDto)
@Controller("workspaces/:workspaceId/chat/conversations")
export class ChatController {
  constructor(private readonly chats: Chats) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_list", summary: "The workspace's conversations", description: "Newest first, with whether replies can be asked for now." })
  @ApiDataResponse(ChatListDto)
  list(@CurrentMember() caller: Membership): Promise<ChatListDto> {
    return this.chats.list(caller.workspaceId!);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_start", summary: "Start a conversation", description: `Saves the first message; ask for the reply next (\`chat_reply\`). Refused: ${writeRefusals}${pictureRefusals}` })
  @ApiDataResponse(ChatConversationDto, { status: HttpStatus.CREATED })
  start(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: SendChatMessageDto): Promise<ChatConversationDto> {
    return this.chats.start(caller, user.id, body.content, body.fileIds);
  }

  @Get(":conversationId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_get", summary: "A conversation with its messages", description: "Messages oldest first; replies with the credits each used and the caller's own rating." })
  @ApiDataResponse(ChatConversationDetailDto)
  get(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<ChatConversationDetailDto> {
    return this.chats.get(caller.workspaceId!, conversationId, user.id);
  }

  @Post(":conversationId/messages")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_send", summary: "Send a message", description: `Saves it; ask for the reply next (\`chat_reply\`). Refused: ${writeRefusals}${pictureRefusals}` })
  @ApiDataResponse(ChatMessageDto, { status: HttpStatus.CREATED })
  send(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Body() body: SendChatMessageDto): Promise<ChatMessageDto> {
    return this.chats.send(caller, user.id, conversationId, body.content, body.fileIds);
  }

  @Post(":conversationId/reply")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "chat_reply",
    summary: "Stream the reply to the last message",
    description:
      "Server-sent events: `text` events (`{ text }`, the reply as it is written), then one `done` event with the saved reply (`ChatMessageDto`: its status and the credits it used). " +
      "The model reads the pictures of the latest message that has any (a smaller copy of each, ai-and-chat.md, Pictures); the hold covers them. " +
      "Closing the connection stops the reply: what was written is saved as `stopped` and charged. A provider failure saves it as `failed`, charged nothing. " +
      `Refused before the stream, as JSON: ${writeRefusals} Also \`credits_exhausted\` (403), \`ai_unavailable\` (503), \`chat_reply_running\` and \`chat_nothing_to_answer\` (409).`,
  })
  @ApiOkResponse({
    description: "The stream. Each event's data is JSON.",
    content: { "text/event-stream": { schema: { oneOf: [{ $ref: getSchemaPath(ChatTextEventDto) }, { $ref: getSchemaPath(ChatMessageDto) }] } } },
  })
  @ApiConflictResponse({ type: ErrorResponse, description: "`chat_reply_running` (one reply at a time), `chat_nothing_to_answer` (the last message is a reply)." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`ai_unavailable`: no AI provider is configured, or staff have not set the AI prices." })
  async reply(@CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Res() res: Response): Promise<void> {
    // Refusals throw here, before any byte is sent, and go out as JSON errors.
    const started = await this.chats.reply(caller, conversationId);
    res.status(HttpStatus.OK);
    res.setHeader("content-type", "text/event-stream; charset=utf-8");
    res.setHeader("cache-control", "no-cache, no-transform");
    res.setHeader("x-accel-buffering", "no");
    res.flushHeaders();
    const stop = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) stop.abort();
    });
    const send = (event: string, data: unknown) => {
      if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const message = await started.run(stop.signal, (text) => send("text", { text }));
    send("done", message);
    res.end();
  }

  @Delete(":conversationId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "chat_delete", summary: "Delete a conversation", description: "By who started it, or the owner and admins (`forbidden` otherwise). Its messages go with it." })
  @ApiNoContentResponse({ description: "Deleted." })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<void> {
    await this.chats.remove(caller, user.id, conversationId);
  }
}

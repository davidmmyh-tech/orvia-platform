/** The dashboard's Help panel: a signed-in user asks Orvistra's support and reads the answers (docs/features/support-chat.md). */
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBody, ApiConsumes, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnsupportedMediaTypeResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { type UploadedBytes, UploadInterceptor } from "@/modules/core/files/files.module";
import { MySupportDto, SUPPORT_LINES_PER_MINUTE, SupportConversationDto, SupportConversations, supportLineBody, SupportPictureQueryDto, WriteSupportLineDto } from "@/modules/core/support/support.module";

const closed = "`support_closed`: the `support_chat` flag is off.";

@ApiTags("support")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("support")
export class HelpController {
  constructor(private readonly conversations: SupportConversations) {}

  @Get()
  @ApiOperation({ operationId: "support_mine", summary: "The Help panel", description: "Support's hours and whether it answers now, the user's open conversation, and the closed ones still kept. Their own only." })
  @ApiDataResponse(MySupportDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  mine(@CurrentUser() user: AuthenticatedUser): Promise<MySupportDto> {
    return this.conversations.mine(user.id);
  }

  @Get("conversations/:conversationId")
  @ApiOperation({ operationId: "support_open", summary: "One of the user's conversations", description: "A closed one too, until it is deleted. Staff notes are never in it." })
  @ApiDataResponse(SupportConversationDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  open(@CurrentUser() user: AuthenticatedUser, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<SupportConversationDto> {
    return this.conversations.one(user.id, conversationId);
  }

  @Post("conversations/:conversationId/read")
  @HttpCode(204)
  @ApiOperation({ operationId: "support_markRead", summary: "The user read staff's answer", description: "Its unread mark goes." })
  @ApiNoContentResponse({ description: "Marked read." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${closed} Or \`csrf_invalid\`.` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<void> {
    await this.conversations.markRead(user.id, conversationId);
  }

  @Post("lines")
  @Throttle({ default: { limit: SUPPORT_LINES_PER_MINUTE, ttl: 60_000 } })
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody(supportLineBody({ workspaceId: { type: "string", format: "uuid" }, page: { type: "string", maxLength: 300 } }))
  @ApiOperation({
    operationId: "support_write",
    summary: "Write to support",
    description: "Words, a picture or both. With no open conversation it starts one, keeping the workspace and the page's path it was written from; a reply gives it back to staff. Taken outside support's hours too. 30 a minute.",
  })
  @ApiDataResponse(SupportConversationDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`body`: too long, or `required` with no picture; `file`: the conversation's workspace is gone)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${closed} Or \`csrf_invalid\`.` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the user cannot open that workspace." })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: "`file_too_large`" })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: "`file_type_unsupported`" })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  write(@CurrentUser() user: AuthenticatedUser, @Body() body: WriteSupportLineDto, @UploadedFile() file: UploadedBytes | undefined): Promise<SupportConversationDto> {
    return this.conversations.write(user.id, body.workspaceId, body.page, { body: body.body, picture: file?.buffer });
  }

  @Get("pictures/:fileId")
  @ApiOperation({ operationId: "support_picture", summary: "A picture of the user's conversations", description: "Sent by either side; its thumbnail with `variant=thumbnail`." })
  @ApiOkResponse({ description: "The picture.", content: { "image/*": { schema: { type: "string", format: "binary" } } } })
  @ApiForbiddenResponse({ type: ErrorResponse, description: closed })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such picture in their conversations." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async picture(@CurrentUser() user: AuthenticatedUser, @Param("fileId", ParseUUIDPipe) fileId: string, @Query() query: SupportPictureQueryDto, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const file = await this.conversations.userPicture(user.id, fileId, query.variant === "thumbnail");
    res.setHeader("Cache-Control", "private, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    return new StreamableFile(file.stream, { type: file.mimeType, length: file.sizeBytes, disposition: "inline" });
  }
}

/** The admin's support inbox (docs/features/support-chat.md): support staff and admins read, take, answer, note and close; an admin gives a conversation to someone else. */
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiConsumes, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse, ApiUnsupportedMediaTypeResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "@/common/responses/api-data-response";
import { type UploadedBytes, UploadInterceptor } from "@/modules/core/files/files.module";
import { AssignSupportDto, ListSupportQuery, StaffSupportConversationDto, StaffWriteSupportLineDto, SupportConversations, supportLineBody, SupportPageDto, SupportPictureQueryDto, SupportStaffDto } from "@/modules/core/support/support.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";

const closedFlag = "`support_closed`: the `support_chat` flag is off (reading still works).";
const role = "`forbidden`: not a `support` or `admin` staff member.";

@ApiTags("support", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@StaffOnly("support", "admin")
@Controller("support")
export class SupportConversationsController {
  constructor(private readonly conversations: SupportConversations) {}

  @Get("conversations")
  @ApiOperation({ operationId: "supportStaff_list", summary: "The support inbox", description: "`unassigned` (waiting on staff, nobody has it), `mine` (not closed, the caller's), `waiting_on_merchant`, `closed`. Waiting ones oldest first, closed newest first; 30 a page." })
  @ApiDataResponse(SupportPageDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: role })
  list(@CurrentStaff() staff: AuthenticatedStaff, @Query() query: ListSupportQuery): Promise<SupportPageDto> {
    return this.conversations.list(staff.id, query.filter ?? "unassigned", query.cursor);
  }

  @Get("staff")
  @ApiOperation({ operationId: "supportStaff_answering", summary: "Who may be given a conversation", description: "Staff members with the `support` or `admin` role who are not disabled." })
  @ApiDataListResponse(SupportStaffDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: role })
  answering(): Promise<SupportStaffDto[]> {
    return this.conversations.answering();
  }

  @Get("conversations/:conversationId")
  @ApiOperation({ operationId: "supportStaff_open", summary: "One conversation, its notes and who wrote" })
  @ApiDataResponse(StaffSupportConversationDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: role })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  open(@Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<StaffSupportConversationDto> {
    return this.conversations.staffOne(conversationId);
  }

  @Post("conversations/:conversationId/take")
  @HttpCode(200)
  @ApiOperation({ operationId: "supportStaff_take", summary: "Take a conversation", description: "Only one nobody has; taking one's own changes nothing. Audited (`support.taken`)." })
  @ApiDataResponse(StaffSupportConversationDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${role} Or ${closedFlag}` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`support_taken`, `support_conversation_closed`" })
  take(@CurrentStaff() staff: AuthenticatedStaff, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<StaffSupportConversationDto> {
    return this.conversations.take(conversationId, staff.id);
  }

  @Post("conversations/:conversationId/assign")
  @StaffOnly("admin")
  @HttpCode(200)
  @ApiOperation({ operationId: "supportStaff_assign", summary: "Give a conversation to someone", description: "Staff admins only. Audited (`support.assigned`)." })
  @ApiDataResponse(StaffSupportConversationDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`staffId`: no such staff member who answers support)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`forbidden\`: not a staff admin. Or ${closedFlag}` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`support_conversation_closed`" })
  assign(@CurrentStaff() staff: AuthenticatedStaff, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Body() body: AssignSupportDto): Promise<StaffSupportConversationDto> {
    return this.conversations.assign(conversationId, body.staffId, staff.id);
  }

  @Post("conversations/:conversationId/lines")
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody(supportLineBody({ internal: { type: "boolean", description: "A note for staff only." } }))
  @ApiOperation({
    operationId: "supportStaff_write",
    summary: "Answer, or add a note",
    description: "A reply takes the conversation if nobody has it, then waits on the merchant; their dashboard hears at once, and with none open they are emailed that an answer waits (at most once an hour, never its words). A note is for staff only and changes nothing. Audited (`support.replied`, `support.noted`), ids only.",
  })
  @ApiDataResponse(StaffSupportConversationDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`body`: too long, or `required` with no picture; `file`: the conversation's workspace is gone)" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${role} Or ${closedFlag}` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`support_taken` (a reply to one someone else has), `support_conversation_closed`" })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: "`file_too_large`" })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: "`file_type_unsupported`" })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  write(@CurrentStaff() staff: AuthenticatedStaff, @Param("conversationId", ParseUUIDPipe) conversationId: string, @Body() body: StaffWriteSupportLineDto, @UploadedFile() file: UploadedBytes | undefined): Promise<StaffSupportConversationDto> {
    return this.conversations.staffWrite(conversationId, staff.id, body.internal ?? false, { body: body.body, picture: file?.buffer });
  }

  @Post("conversations/:conversationId/close")
  @HttpCode(200)
  @ApiOperation({ operationId: "supportStaff_close", summary: "Close a conversation", description: "The user's next line starts another. Closing a closed one changes nothing. Audited (`support.closed`)." })
  @ApiDataResponse(StaffSupportConversationDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${role} Or ${closedFlag}` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`support_conversation_not_found`" })
  close(@CurrentStaff() staff: AuthenticatedStaff, @Param("conversationId", ParseUUIDPipe) conversationId: string): Promise<StaffSupportConversationDto> {
    return this.conversations.close(conversationId, staff.id);
  }

  @Get("pictures/:fileId")
  @ApiOperation({ operationId: "supportStaff_picture", summary: "A picture of a conversation", description: "Its thumbnail with `variant=thumbnail`." })
  @ApiOkResponse({ description: "The picture.", content: { "image/*": { schema: { type: "string", format: "binary" } } } })
  @ApiForbiddenResponse({ type: ErrorResponse, description: role })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async picture(@Param("fileId", ParseUUIDPipe) fileId: string, @Query() query: SupportPictureQueryDto, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const file = await this.conversations.staffPicture(fileId, query.variant === "thumbnail");
    res.setHeader("Cache-Control", "private, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    return new StreamableFile(file.stream, { type: file.mimeType, length: file.sizeBytes, disposition: "inline" });
  }
}

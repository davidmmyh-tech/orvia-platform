import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { AiFeedback } from "../../domain/ai-feedback";
import { AiFeedbackDetailDto, AiFeedbackNumbersDto, AiFeedbackNumbersQueryDto, AiFeedbackPageDto, AiFeedbackQueryDto, AiFeedbackRequestDto, ReviewAiFeedbackDto } from "../../domain/ai-feedback.dto";

/** Feedback on outputs, for staff (docs/features/output-feedback.md). Admins and editors read and review; admins delete. */
@ApiTags("ai", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("ai-feedback")
export class AiFeedbackController {
  constructor(private readonly feedback: AiFeedback) {}

  @Get()
  @ApiOperation({ operationId: "aiFeedback_list", summary: "Feedback on outputs", description: "Any staff member. Newest first, 50 a page, filtered by rating, report reason, model, action, status, workspace and the day it was given. Each item has only the first line of its notes." })
  @ApiDataResponse(AiFeedbackPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  list(@Query() query: AiFeedbackQueryDto): Promise<AiFeedbackPageDto> {
    return this.feedback.list(query);
  }

  @Get("numbers")
  @ApiOperation({ operationId: "aiFeedback_numbers", summary: "Feedback numbers per model and action", description: "Any staff member. Over a range of UTC days (default: the last 30): good and not-good ratings, reports by reason, how many have notes, and the credits spent per good rating, which compares models for cost." })
  @ApiDataResponse(AiFeedbackNumbersDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  numbers(@Query() query: AiFeedbackNumbersQueryDto): Promise<AiFeedbackNumbersDto> {
    return this.feedback.numbers(query.from, query.to);
  }

  @Get(":feedbackId")
  @ApiOperation({ operationId: "aiFeedback_get", summary: "One feedback item", description: "Any staff member. The rating, the report and its notes, the output that was rated (null once deleted), and staff's review." })
  @ApiParam({ name: "feedbackId", format: "uuid" })
  @ApiDataResponse(AiFeedbackDetailDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  get(@Param("feedbackId", ParseUUIDPipe) feedbackId: string): Promise<AiFeedbackDetailDto> {
    return this.feedback.get(feedbackId);
  }

  @Post(":feedbackId/request-view")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "aiFeedback_viewRequest", summary: "Show what was asked", description: "Any staff member. For a chat reply: the message it answered. It is a business's own data, so every call is recorded as `feedback.request_viewed`." })
  @ApiParam({ name: "feedbackId", format: "uuid" })
  @ApiDataResponse(AiFeedbackRequestDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  viewRequest(@Param("feedbackId", ParseUUIDPipe) feedbackId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<AiFeedbackRequestDto> {
    return this.feedback.request(feedbackId, staff.id);
  }

  @Post(":feedbackId/review")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ operationId: "aiFeedback_review", summary: "Mark reviewed, with an internal note", description: "Any staff member. Sets the status to `reviewed` and the internal note (empty clears it). Neither is shown to the customer. Recorded as `feedback.reviewed`, without the note's text. Sending the same again records nothing." })
  @ApiParam({ name: "feedbackId", format: "uuid" })
  @ApiDataResponse(AiFeedbackDetailDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  review(@Param("feedbackId", ParseUUIDPipe) feedbackId: string, @Body() body: ReviewAiFeedbackDto, @CurrentStaff() staff: AuthenticatedStaff): Promise<AiFeedbackDetailDto> {
    return this.feedback.review(feedbackId, body.staffNote, staff.id);
  }

  @Delete(":feedbackId")
  @StaffOnly("admin")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "aiFeedback_delete", summary: "Delete a feedback item", description: "Staff admins, on a person's request: the notes can hold personal data. Recorded as `feedback.deleted`, without the notes." })
  @ApiParam({ name: "feedbackId", format: "uuid" })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async remove(@Param("feedbackId", ParseUUIDPipe) feedbackId: string, @CurrentStaff() staff: AuthenticatedStaff): Promise<void> {
    await this.feedback.remove(feedbackId, staff.id);
  }
}

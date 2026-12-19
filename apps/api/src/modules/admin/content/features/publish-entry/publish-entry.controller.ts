/** Staff publish an entry's draft as a new version, which queues a landing refresh (landing-cms.md). */
import { Body, Controller, HttpStatus, Param, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { ContentKey } from "@orvistra/content/schemas";
import { IsInt, Min } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { RequestId } from "@/common/responses/request-id.middleware";
import { type AuthenticatedStaff, CurrentStaff } from "@/modules/admin/auth/auth.module";
import { ApiContentKeyParam, ContentEntries, ContentKeyPipe, PublishResultDto } from "@/modules/core/content/content.module";

export class PublishEntryDto {
  @ApiProperty({ description: "The draftVersion the editor shows; refused if the draft changed since.", example: 4, minimum: 1 })
  @IsInt()
  @Min(1)
  draftVersion: number;
}

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/entries")
export class PublishEntryController {
  constructor(private readonly entries: ContentEntries) {}

  @Post(":key/publish")
  @ApiOperation({
    operationId: "content_publish",
    summary: "Publish an entry's draft",
    description: "Any signed-in staff member. Stores the draft as a new published version and queues a landing refresh.",
  })
  @ApiContentKeyParam()
  @ApiDataResponse(PublishResultDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: empty fields (`rule: required`), with their paths." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_draft_conflict` (the draft changed) or `content_no_changes` (already published)." })
  publish(
    @Param("key", ContentKeyPipe) key: ContentKey,
    @Body() body: PublishEntryDto,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<PublishResultDto> {
    return this.entries.publish(key, body.draftVersion, actor.id, requestId);
  }
}

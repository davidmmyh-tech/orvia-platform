/**
 * Staff save an entry's draft over the version they loaded; a save by someone else since is a conflict
 * (landing-cms.md).
 */
import { Body, Controller, Param, Put } from "@nestjs/common";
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
import { IsInt, IsObject, Min } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff } from "@/modules/admin/auth/auth.module";
import { ApiContentKeyParam, ContentEntries, ContentEntryDto, ContentKeyPipe } from "@/modules/core/content/content.module";

export class SaveDraftDto {
  @ApiProperty({ description: "The draftVersion the editor loaded. Refused with content_draft_conflict if someone saved since.", example: 3, minimum: 1 })
  @IsInt()
  @Min(1)
  baseVersion: number;

  @ApiProperty({
    description: "The whole entry in its @orvistra/content shape. Empty strings are allowed in a draft; publishing needs them filled.",
    type: "object",
    additionalProperties: true,
  })
  @IsObject()
  content: Record<string, unknown>;
}

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/entries")
export class SaveDraftController {
  constructor(private readonly entries: ContentEntries) {}

  @Put(":key/draft")
  @ApiOperation({
    operationId: "content_saveDraft",
    summary: "Save an entry's draft",
    description: "Any signed-in staff member. The landing does not change until the draft is published.",
  })
  @ApiContentKeyParam()
  @ApiDataResponse(ContentEntryDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`, with each field's path in the content (`hero.headline.ar`)." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_draft_conflict`: someone saved since baseVersion." })
  save(
    @Param("key", ContentKeyPipe) key: ContentKey,
    @Body() body: SaveDraftDto,
    @CurrentStaff() actor: AuthenticatedStaff,
  ): Promise<ContentEntryDto> {
    return this.entries.saveDraft(key, body, actor.id);
  }
}

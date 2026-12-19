/** Staff publish an older version of an entry again, as a new version (landing-cms.md). */
import { Controller, HttpStatus, Param, ParseIntPipe, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { ContentKey } from "@orvistra/content/schemas";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { RequestId } from "@/common/responses/request-id.middleware";
import { type AuthenticatedStaff, CurrentStaff } from "@/modules/admin/auth/auth.module";
import { ApiContentKeyParam, ContentEntries, ContentKeyPipe, PublishResultDto } from "@/modules/core/content/content.module";

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/entries")
export class RollbackEntryController {
  constructor(private readonly entries: ContentEntries) {}

  @Post(":key/versions/:version/rollback")
  @ApiOperation({
    operationId: "content_rollback",
    summary: "Publish an older version again",
    description:
      "Any signed-in staff member. Publishes a copy of the version as a new version and queues a landing refresh. The draft is reset to it too, so unpublished draft changes are discarded.",
  })
  @ApiContentKeyParam()
  @ApiParam({ name: "version", type: Number, description: "The version to publish again.", example: 2 })
  @ApiDataResponse(PublishResultDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: the old version no longer matches the content schema." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such entry or version." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_no_changes` (it is the live version) or `content_draft_conflict` (saved at the same moment)." })
  rollback(
    @Param("key", ContentKeyPipe) key: ContentKey,
    @Param("version", ParseIntPipe) version: number,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<PublishResultDto> {
    return this.entries.rollback(key, version, actor.id, requestId);
  }
}

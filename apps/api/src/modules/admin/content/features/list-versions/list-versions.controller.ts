import { Controller, Get, Param } from "@nestjs/common";
import { ApiCookieAuth, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { ContentKey } from "@orvistra/content/schemas";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { ApiContentKeyParam, ContentEntries, ContentKeyPipe, ContentVersionDto, HISTORY_LIMIT } from "@/modules/core/content/content.module";

/** Enough history to roll back to; older versions stay stored. */

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/entries")
export class ListVersionsController {
  constructor(private readonly entries: ContentEntries) {}

  @Get(":key/versions")
  @ApiOperation({
    operationId: "content_listVersions",
    summary: "List an entry's published versions",
    description: `Any signed-in staff member. Newest first, the latest ${HISTORY_LIMIT}.`,
  })
  @ApiContentKeyParam()
  @ApiDataListResponse(ContentVersionDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  list(@Param("key", ContentKeyPipe) key: ContentKey): Promise<ContentVersionDto[]> {
    return this.entries.versions(key);
  }
}

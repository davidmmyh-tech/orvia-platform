/** Any staff member reads one CMS entry with its draft (landing-cms.md). */
import { Controller, Get, Param } from "@nestjs/common";
import { ApiCookieAuth, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { ContentKey } from "@orvistra/content/schemas";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { ApiContentKeyParam, ContentEntries, ContentEntryDto, ContentKeyPipe } from "@/modules/core/content/content.module";

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/entries")
export class GetEntryController {
  constructor(private readonly entries: ContentEntries) {}

  @Get(":key")
  @ApiOperation({ operationId: "content_getEntry", summary: "Get an entry with its draft", description: "Any signed-in staff member." })
  @ApiContentKeyParam()
  @ApiDataResponse(ContentEntryDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: unknown key, or not seeded yet." })
  get(@Param("key", ContentKeyPipe) key: ContentKey): Promise<ContentEntryDto> {
    return this.entries.get(key);
  }
}

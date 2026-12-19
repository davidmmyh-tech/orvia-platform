/** Any staff member lists the CMS entries, in the order of the landing (landing-cms.md). */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { ContentEntries, ContentEntrySummaryDto } from "@/modules/core/content/content.module";

@ApiTags("content", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("content/entries")
export class ListEntriesController {
  constructor(private readonly entries: ContentEntries) {}

  @Get()
  @ApiOperation({
    operationId: "content_listEntries",
    summary: "List the CMS entries",
    description: "Any signed-in staff member. In a fixed order: landing, contact, then the legal pages. Entries not seeded yet are left out.",
  })
  @ApiDataListResponse(ContentEntrySummaryDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  list(): Promise<ContentEntrySummaryDto[]> {
    return this.entries.list();
  }
}

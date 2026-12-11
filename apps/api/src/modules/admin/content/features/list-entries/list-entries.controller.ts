import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { contentKeys } from "@orvia/content/schemas";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { ContentEntrySummaryDto, entryInclude, toEntrySummary } from "../../domain/content-entry.dto";

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/entries")
export class ListEntriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    operationId: "content_listEntries",
    summary: "List the CMS entries",
    description: "Any signed-in staff member. In a fixed order: landing, pricing, contact, then the legal pages. Entries not seeded yet are left out.",
  })
  @ApiDataListResponse(ContentEntrySummaryDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  async list(): Promise<ContentEntrySummaryDto[]> {
    const entries = await this.prisma.contentEntry.findMany({ include: entryInclude });
    return entries
      .map(toEntrySummary)
      .sort((a, b) => contentKeys.indexOf(a.key) - contentKeys.indexOf(b.key));
  }
}

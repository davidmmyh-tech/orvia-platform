/**
 * What the landing reads: the latest published version of every entry (landing-cms.md). Public, cached
 * for a minute.
 */
import { Controller, Get } from "@nestjs/common";
import { ApiNotFoundResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { ContentEntries, PublishedContentDto } from "@/modules/core/content/content.module";

@ApiTags("content")
@Public()
@Controller("content/published")
export class PublishedContentController {
  constructor(private readonly entries: ContentEntries) {}

  @Get()
  // The landing build calls this once per build; the limit only stops abuse.
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    operationId: "content_published",
    summary: "The published landing content",
    description:
      "Public: it is what the public site shows. The latest published version of every entry, read by the landing build. Cached for a minute; a publish clears the cache.",
  })
  @ApiDataResponse(PublishedContentDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: an entry has never been published (run content:seed)." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  published(): Promise<PublishedContentDto> {
    return this.entries.publishedContent();
  }
}

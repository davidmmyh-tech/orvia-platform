import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { Controller, Get, HttpStatus, Inject } from "@nestjs/common";
import { ApiNotFoundResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { contentKeys } from "@orvia/content/schemas";
import type { Cache } from "cache-manager";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../common/responses/api-data-response";
import { Public } from "../../../../common/security/public";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { PublishedContentDto } from "../../domain/content-entry.dto";
import { PUBLISHED_CACHE_KEY } from "../../domain/content-publisher";

const CACHE_TTL_MS = 60_000;

@ApiTags("content")
@Public()
@Controller("content/published")
export class PublishedContentController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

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
  async published(): Promise<PublishedContentDto> {
    const cached = await this.cache.get<PublishedContentDto>(PUBLISHED_CACHE_KEY);
    if (cached) return cached;

    const entries = await this.prisma.contentEntry.findMany({
      where: { publishedVersion: { not: null } },
      select: { key: true, publishedVersion: true, versions: { select: { version: true, content: true }, orderBy: { version: "desc" }, take: 1 } },
    });
    const byKey = new Map(entries.map((entry) => [entry.key, entry.versions[0]?.content]));
    if (contentKeys.some((key) => byKey.get(key) === undefined)) {
      throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Some content entries are not published");
    }

    const published = Object.fromEntries(contentKeys.map((key) => [key, byKey.get(key)])) as unknown as PublishedContentDto;
    await this.cache.set(PUBLISHED_CACHE_KEY, published, CACHE_TTL_MS);
    return published;
  }
}

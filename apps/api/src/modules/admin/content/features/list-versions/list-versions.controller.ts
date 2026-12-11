import { Controller, Get, HttpStatus, Param } from "@nestjs/common";
import { ApiCookieAuth, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { ContentKey } from "@orvia/content/schemas";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { ContentVersionDto } from "../../domain/content-entry.dto";
import { ApiContentKeyParam, ContentKeyPipe } from "../../domain/content-key";

/** Enough history to roll back to; older versions stay stored. */
const HISTORY_LIMIT = 50;

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/entries")
export class ListVersionsController {
  constructor(private readonly prisma: PrismaService) {}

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
  async list(@Param("key", ContentKeyPipe) key: ContentKey): Promise<ContentVersionDto[]> {
    const entry = await this.prisma.contentEntry.findUnique({
      where: { key },
      select: {
        publishedVersion: true,
        versions: {
          orderBy: { version: "desc" },
          take: HISTORY_LIMIT,
          select: { version: true, publishedAt: true, rolledBackFrom: true, publishedBy: { select: { displayName: true } } },
        },
      },
    });
    if (!entry) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content entry not seeded");
    return entry.versions.map((version) => ({
      version: version.version,
      publishedAt: version.publishedAt.toISOString(),
      publishedByName: version.publishedBy?.displayName ?? null,
      rolledBackFrom: version.rolledBackFrom,
      live: version.version === entry.publishedVersion,
    }));
  }
}

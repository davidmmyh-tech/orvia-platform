import { Controller, Get, HttpStatus, Param } from "@nestjs/common";
import { ApiCookieAuth, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { ContentKey } from "@orvia/content/schemas";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { ContentEntryDto, entryInclude, toEntry } from "../../domain/content-entry.dto";
import { ApiContentKeyParam, ContentKeyPipe } from "../../domain/content-key";

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/entries")
export class GetEntryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(":key")
  @ApiOperation({ operationId: "content_getEntry", summary: "Get an entry with its draft", description: "Any signed-in staff member." })
  @ApiContentKeyParam()
  @ApiDataResponse(ContentEntryDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: unknown key, or not seeded yet." })
  async get(@Param("key", ContentKeyPipe) key: ContentKey): Promise<ContentEntryDto> {
    const entry = await this.prisma.contentEntry.findUnique({ where: { key }, include: entryInclude });
    if (!entry) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content entry not seeded");
    return toEntry(entry);
  }
}

import { Body, Controller, HttpStatus, Param, Put } from "@nestjs/common";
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
import type { ContentKey } from "@orvia/content/schemas";
import { IsInt, IsObject, Min } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import type { Prisma } from "../../../../../generated/prisma/client";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { type AuthenticatedStaff, CurrentStaff } from "../../../auth/auth.module";
import { ContentEntryDto, entryInclude, toEntry } from "../../domain/content-entry.dto";
import { ApiContentKeyParam, ContentKeyPipe } from "../../domain/content-key";
import { draftConflict } from "../../domain/content-publisher";
import { parseContent } from "../../domain/content-validation";
import { ContentEvent } from "../../domain/content.events";

export class SaveDraftDto {
  @ApiProperty({ description: "The draftVersion the editor loaded. Refused with content_draft_conflict if someone saved since.", example: 3, minimum: 1 })
  @IsInt()
  @Min(1)
  baseVersion: number;

  @ApiProperty({
    description: "The whole entry in its @orvia/content shape. Empty strings are allowed in a draft; publishing needs them filled.",
    type: "object",
    additionalProperties: true,
  })
  @IsObject()
  content: Record<string, unknown>;
}

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/entries")
export class SaveDraftController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SaveDraftController.name);
  }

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
  async save(
    @Param("key", ContentKeyPipe) key: ContentKey,
    @Body() body: SaveDraftDto,
    @CurrentStaff() actor: AuthenticatedStaff,
  ): Promise<ContentEntryDto> {
    const content = parseContent(key, body.content) as Prisma.InputJsonValue;
    const { count } = await this.prisma.contentEntry.updateMany({
      where: { key, draftVersion: body.baseVersion },
      data: { draft: content, draftVersion: { increment: 1 }, draftUpdatedAt: this.clock.now(), draftUpdatedById: actor.id },
    });
    if (count === 0) {
      const exists = await this.prisma.contentEntry.count({ where: { key } });
      if (!exists) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content entry not seeded");
      throw draftConflict();
    }

    const entry = await this.prisma.contentEntry.findUniqueOrThrow({ where: { key }, include: entryInclude });
    this.logger.info({ event: ContentEvent.saved, actorId: actor.id, entryKey: key, draftVersion: entry.draftVersion }, "Content draft saved");
    return toEntry(entry);
  }
}

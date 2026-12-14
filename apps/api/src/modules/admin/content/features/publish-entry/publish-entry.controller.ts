import { Body, Controller, HttpStatus, Param, Post } from "@nestjs/common";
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
import { IsInt, Min } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../../common/errors/error-codes";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { RequestId } from "../../../../../common/responses/request-id.middleware";
import type { Prisma } from "../../../../../generated/prisma/client";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { type AuthenticatedStaff, CurrentStaff } from "../../../auth/auth.module";
import { entryInclude, toEntry } from "../../domain/content-entry.dto";
import { ApiContentKeyParam, ContentKeyPipe } from "../../domain/content-key";
import { ContentPublisher, draftConflict } from "../../domain/content-publisher";
import { assertPublishable } from "../../domain/content-validation";
import { ContentEvent } from "../../domain/content.events";
import { PublishResultDto } from "../../domain/publish-result.dto";

export class PublishEntryDto {
  @ApiProperty({ description: "The draftVersion the editor shows; refused if the draft changed since.", example: 4, minimum: 1 })
  @IsInt()
  @Min(1)
  draftVersion: number;
}

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/entries")
export class PublishEntryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: ContentPublisher,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PublishEntryController.name);
  }

  @Post(":key/publish")
  @ApiOperation({
    operationId: "content_publish",
    summary: "Publish an entry's draft",
    description: "Any signed-in staff member. Stores the draft as a new published version and queues a landing refresh.",
  })
  @ApiContentKeyParam()
  @ApiDataResponse(PublishResultDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: empty fields (`rule: required`), with their paths." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_draft_conflict` (the draft changed) or `content_no_changes` (already published)." })
  async publish(
    @Param("key", ContentKeyPipe) key: ContentKey,
    @Body() body: PublishEntryDto,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<PublishResultDto> {
    const entry = await this.prisma.contentEntry.findUnique({ where: { key } });
    if (!entry) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content entry not seeded");
    if (entry.draftVersion !== body.draftVersion) throw draftConflict();
    if (entry.publishedDraftVersion === entry.draftVersion) {
      throw new AppException(ErrorCode.content_no_changes, HttpStatus.CONFLICT, "Draft is already published");
    }

    const content = assertPublishable(key, entry.draft) as Prisma.InputJsonValue;
    const version = await this.publisher.addVersion({ key, content, actorId: actor.id, draftVersion: body.draftVersion });
    this.logger.info({ event: ContentEvent.published, actorId: actor.id, entryKey: key, version }, "Content published");

    const refresh = await this.publisher.afterPublish(actor.id, requestId);
    const updated = await this.prisma.contentEntry.findUniqueOrThrow({ where: { key }, include: entryInclude });
    return { entry: toEntry(updated), refresh };
  }
}

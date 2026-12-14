import { Controller, HttpStatus, Param, ParseIntPipe, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { ContentKey } from "@orvia/content/schemas";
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
import { ContentPublisher } from "../../domain/content-publisher";
import { assertPublishable } from "../../domain/content-validation";
import { ContentEvent } from "../../domain/content.events";
import { PublishResultDto } from "../../domain/publish-result.dto";

@ApiTags("content", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("content/entries")
export class RollbackEntryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: ContentPublisher,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RollbackEntryController.name);
  }

  @Post(":key/versions/:version/rollback")
  @ApiOperation({
    operationId: "content_rollback",
    summary: "Publish an older version again",
    description:
      "Any signed-in staff member. Publishes a copy of the version as a new version and queues a landing refresh. The draft is reset to it too, so unpublished draft changes are discarded.",
  })
  @ApiContentKeyParam()
  @ApiParam({ name: "version", type: Number, description: "The version to publish again.", example: 2 })
  @ApiDataResponse(PublishResultDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: the old version no longer matches the content schema." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`csrf_invalid`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such entry or version." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`content_no_changes` (it is the live version) or `content_draft_conflict` (saved at the same moment)." })
  async rollback(
    @Param("key", ContentKeyPipe) key: ContentKey,
    @Param("version", ParseIntPipe) version: number,
    @CurrentStaff() actor: AuthenticatedStaff,
    @RequestId() requestId: string,
  ): Promise<PublishResultDto> {
    const entry = await this.prisma.contentEntry.findUnique({ where: { key } });
    const target = entry
      ? await this.prisma.contentVersion.findUnique({ where: { entryKey_version: { entryKey: key, version } } })
      : null;
    if (!entry || !target) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content version not found");
    if (version === entry.publishedVersion) {
      throw new AppException(ErrorCode.content_no_changes, HttpStatus.CONFLICT, "Version is already live");
    }

    // The schema may have changed since that version was published.
    const content = assertPublishable(key, target.content) as Prisma.InputJsonValue;
    const newVersion = await this.publisher.addVersion({ key, content, actorId: actor.id, draftVersion: entry.draftVersion, rolledBackFrom: version });
    this.logger.info({ event: ContentEvent.rolledBack, actorId: actor.id, entryKey: key, version: newVersion, rolledBackFrom: version }, "Content rolled back");

    const refresh = await this.publisher.afterPublish(actor.id, requestId);
    const updated = await this.prisma.contentEntry.findUniqueOrThrow({ where: { key }, include: entryInclude });
    return { entry: toEntry(updated), refresh };
  }
}

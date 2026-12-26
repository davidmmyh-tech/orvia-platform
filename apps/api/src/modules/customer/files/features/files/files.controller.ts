import { Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
  ApiUnsupportedMediaTypeResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { FileContentQueryDto, Files, ListFilesDto, RangeNotSatisfiable, UpdateFileDto, type UploadedBytes, UploadFileBodyDto, UploadFileDto, UploadInterceptor, WorkspaceFileDto, WorkspaceFilesPageDto } from "@/modules/core/files/files.module";


const workspaceRefusals = "the workspace refusals: `account_pending_deletion`, `account_suspended`";
const writeRefusals = `\`files_closed\` (flag \`brand_assets\` off), \`plan_required\` (adding or saving a file with no plan: it does not fit in the base storage and what was given), \`forbidden\` (a member: only the owner and admins add and delete files), or ${workspaceRefusals}.`;

/**
 * A workspace's files (docs/features/files-and-storage.md). Anyone who can open the workspace
 * sees and reads them; the account's owner and admins upload and delete. Files are private: the
 * bytes are only ever sent through these routes, after the access check.
 */
@ApiTags("files")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/files")
export class FilesController {
  constructor(private readonly files: Files) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "files_list",
    summary: "The workspace's files",
    description: "Newest first, 50 a page, with what the workspace takes in storage. Thumbnails are not listed: ask a file's content with `variant=thumbnail`. Works with `brand_assets` off.",
  })
  @ApiDataResponse(WorkspaceFilesPageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `One of ${workspaceRefusals}.` })
  list(@CurrentMember() caller: Membership, @Query() query: ListFilesDto): Promise<WorkspaceFilesPageDto> {
    return this.files.list(caller.workspaceId!, manages(caller.role), query);
  }

  @Post()
  @WorkspaceAccess("admin")
  // An upload is decoded and re-encoded: 60 an hour for one person is plenty for a real one.
  @Throttle({ default: { limit: 60, ttl: 60 * 60 * 1000 } })
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes("multipart/form-data")
  @ApiBody({ type: UploadFileBodyDto })
  @ApiOperation({
    operationId: "files_upload",
    summary: "Upload a file",
    description:
      "One image as `multipart/form-data`, at most 10 MB. Its type is read from its content: a logo is PNG or WebP, a photo JPEG, PNG or WebP. It is stored re-encoded, without the camera's metadata, with a thumbnail. Counts against the account's storage, thumbnail included.",
  })
  @ApiDataResponse(WorkspaceFileDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: no file, an unknown `kind`, a logo without its `slot`, or a `productId` that is not a product of this workspace (`not_found`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`storage_full\` (details: \`limitBytes\`, \`usedBytes\`), or ${writeRefusals}` })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: "`file_too_large`" })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponse, description: "`file_type_unsupported`: the content is not a type this kind takes." })
  @ApiUnprocessableEntityResponse({ type: ErrorResponse, description: "`file_unreadable`: the image is damaged or too large in pixels." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`: nothing was stored; try again." })
  async upload(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: UploadFileDto, @UploadedFile() file: UploadedBytes | undefined): Promise<WorkspaceFileDto> {
    await this.files.assertOpen();
    return this.files.upload({ workspaceId: caller.workspaceId!, accountId: caller.accountId, userId: user.id, kind: body.kind, slot: body.slot, label: body.label, productId: body.productId, bytes: file?.buffer, originalName: file?.originalname });
  }

  @Get(":fileId/content")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "files_content",
    summary: "A file's bytes",
    description:
      "The file itself (an image, a 3D model or a video), or its thumbnail with `variant=thumbnail`. Sent through the API after the access check; there is no public link. With `download=1` it is sent as a download. A part can be asked for with `Range: bytes=a-b` (also `a-` and `-n`), which is how a player seeks in a video: the answer is then 206 with `Content-Range`. A header that asks for several parts, or is not understood, is ignored and the whole file is sent.",
  })
  @ApiHeader({ name: "Range", required: false, description: "One part of the file: `bytes=a-b`, `bytes=a-` or `bytes=-n`.", example: "bytes=0-1048575" })
  @ApiOkResponse({
    description: "The whole file.",
    headers: { "Accept-Ranges": { description: "Always `bytes`: a part can be asked for.", schema: { type: "string", enum: ["bytes"] } } },
    content: { "image/*": { schema: { type: "string", format: "binary" } }, "video/mp4": { schema: { type: "string", format: "binary" } }, "model/gltf-binary": { schema: { type: "string", format: "binary" } } },
  })
  @ApiResponse({
    status: 206,
    description: "The part asked for.",
    headers: {
      "Content-Range": { description: "`bytes a-b/size`: the part sent, and the size of the whole file.", schema: { type: "string", example: "bytes 0-1048575/5242880" } },
      "Accept-Ranges": { description: "Always `bytes`.", schema: { type: "string", enum: ["bytes"] } },
    },
    content: { "image/*": { schema: { type: "string", format: "binary" } }, "video/mp4": { schema: { type: "string", format: "binary" } }, "model/gltf-binary": { schema: { type: "string", format: "binary" } } },
  })
  @ApiResponse({
    status: 416,
    type: ErrorResponse,
    description: "`validation_failed` (details: `range`, `unsatisfiable`): the part starts past the end of the file. `Content-Range` is `bytes */size`.",
    headers: { "Content-Range": { description: "`bytes */size`: the size of the whole file.", schema: { type: "string", example: "bytes */5242880" } } },
  })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `One of ${workspaceRefusals}.` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such file in this workspace, or it has no such variant." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async content(
    @CurrentMember() caller: Membership,
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Query() query: FileContentQueryDto,
    @Headers("range") range: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    res.setHeader("Accept-Ranges", "bytes");
    const file = await this.files.open(caller.workspaceId!, fileId, query.variant, range).catch((error: unknown) => {
      if (error instanceof RangeNotSatisfiable) res.setHeader("Content-Range", `bytes */${error.sizeBytes}`);
      throw error;
    });
    // A file never changes once stored, so the browser may keep it; `private` keeps it out of shared caches.
    res.setHeader("Cache-Control", "private, max-age=3600, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // The dashboard is another origin of the same site, and shows files in <img>: allowed for the same site only.
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    // Shown in an <img> or played in a <video> only: opened on its own, the response can run nothing.
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    if (file.range) {
      res.status(HttpStatus.PARTIAL_CONTENT);
      res.setHeader("Content-Range", `bytes ${file.range.start}-${file.range.end}/${file.sizeBytes}`);
    }
    return new StreamableFile(file.stream, {
      type: file.mimeType,
      length: file.range ? file.range.end - file.range.start + 1 : file.sizeBytes,
      disposition: `${query.download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.downloadName)}`,
    });
  }

  @Patch(":fileId")
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "files_update",
    summary: "Change a file's name, description, label or product",
    description: "Any listed file: what it is called and a description of what it shows. A photo also: its label, and the product of the brief it is linked to. A field left out stays; null clears it. The name also names the download.",
  })
  @ApiDataResponse(WorkspaceFileDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: a name or description too long, a name with nothing left once cleaned (`isNotEmpty`), a `label` or `productId` on a file that is not a photo (`only_for_photos`), or a `productId` that is not a product of this workspace (`not_found`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async update(@CurrentMember() caller: Membership, @Param("fileId", ParseUUIDPipe) fileId: string, @Body() body: UpdateFileDto): Promise<WorkspaceFileDto> {
    await this.files.assertOpen();
    return this.files.update(caller.workspaceId!, fileId, { name: body.name, description: body.description, label: body.label, productId: body.productId });
  }

  @Post(":fileId/keep")
  @WorkspaceAccess("admin")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "files_keep",
    summary: "Save a file the team made",
    description: "A file the team made is temporary: it is deleted on its `expiresAt` unless it is saved. Saving keeps it and counts it against the account's storage from then. Refused when it does not fit; the file then stays until its day. Saving a kept file changes nothing.",
  })
  @ApiDataResponse(WorkspaceFileDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `\`storage_full\` (details: \`limitBytes\`, \`usedBytes\`), or ${writeRefusals}` })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async keep(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("fileId", ParseUUIDPipe) fileId: string): Promise<WorkspaceFileDto> {
    await this.files.assertOpen();
    return this.files.keep(caller.workspaceId!, caller.accountId, fileId, user.id);
  }

  @Delete(":fileId")
  @WorkspaceAccess("admin")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "files_delete", summary: "Delete a file", description: "The file and its thumbnail go, and their space is given back at once. It cannot be undone." })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("fileId", ParseUUIDPipe) fileId: string): Promise<void> {
    await this.files.assertOpen();
    await this.files.remove(caller.workspaceId!, fileId, user.id);
  }
}

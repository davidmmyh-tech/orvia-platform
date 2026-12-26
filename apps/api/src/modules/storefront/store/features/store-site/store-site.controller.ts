/** A store's site and its pictures, for the stores app to draw its pages (docs/features/sites/templates.md). */
import { Controller, Get, Header, Headers, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Res, StreamableFile } from "@nestjs/common";
import { ApiHeader, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiSecurity, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import type { Response } from "express";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { RangeNotSatisfiable } from "@/modules/core/files/files.module";
import { StoreSiteDto, StoreSites, type StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/store")
export class StoreSiteController {
  constructor(private readonly sites: StoreSites) {}

  @Get("site")
  @ApiOperation({
    operationId: "storefront_storeSite",
    summary: "The request's store's site",
    description:
      "The sites app only. The store's template, that template's settings (saved ones, or its defaults), the store's facts read from the brief and the brand kit, and the pictures its pages may show. Published or not: the sites app decides who sees it.",
  })
  @ApiDataResponse(StoreSiteDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`: no store has this id, or it has no address yet." })
  site(@CurrentStore() scope: StoreScope): Promise<StoreSiteDto> {
    return this.sites.site(scope);
  }

  @Get("pictures/:fileId")
  @Header("X-Content-Type-Options", "nosniff")
  @ApiOperation({
    operationId: "storefront_storePicture",
    summary: "One picture of the request's store",
    description:
      "The sites app only. The bytes of a picture the store's pages show (one of the ids in the site's `pictures`), or of a 3D model they show (one of its `models`, a GLB file). For a video they show (one of its `videos`, or one a custom page names) it is the video's poster, the picture shown before it plays. Any other file of the workspace answers `not_found`. Until object storage serves public pictures (plan 10, stage 10), the sites app keeps what it reads here.",
  })
  @ApiOkResponse({ description: "The picture, or the model.", content: { "image/*": { schema: { type: "string", format: "binary" } }, "model/gltf-binary": { schema: { type: "string", format: "binary" } } } })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store's pages show no such picture." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async picture(@CurrentStore() scope: StoreScope, @Param("fileId", ParseUUIDPipe) fileId: string): Promise<StreamableFile> {
    const found = await this.sites.picture(scope, fileId);
    if (!found) throw new NotFoundException();
    return new StreamableFile(found.bytes, { type: found.mimeType, length: found.bytes.length });
  }

  @Get("videos/:fileId")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Accept-Ranges", "bytes")
  @ApiOperation({
    operationId: "storefront_storeVideo",
    summary: "One video of the request's store",
    description:
      "The sites app only. A video the store's pages show (docs/features/videos.md, \"On the store\"): one of the ids in the site's `videos`, or one a custom page's video block names. Sent as a stream, never held whole. A part can be asked for with `Range: bytes=a-b` (also `a-` and `-n`), which is how a player seeks: the answer is then 206 with `Content-Range`. A header that asks for several parts, or is not understood, is ignored and the whole file is sent. Its poster is asked for as a picture, by the same id (`storefront_storePicture`). A public store's video has a public copy the sites app serves itself (docs/features/sites/pictures.md): this is for a draft, a preview and the time before the copy is made.",
  })
  @ApiHeader({ name: "Range", required: false, description: "One part of the file: `bytes=a-b`, `bytes=a-` or `bytes=-n`.", example: "bytes=0-1048575" })
  @ApiOkResponse({
    description: "The whole video.",
    headers: { "Accept-Ranges": { description: "Always `bytes`: a part can be asked for.", schema: { type: "string", enum: ["bytes"] } } },
    content: { "video/mp4": { schema: { type: "string", format: "binary" } } },
  })
  @ApiResponse({
    status: 206,
    description: "The part asked for.",
    headers: {
      "Content-Range": { description: "`bytes a-b/size`: the part sent, and the size of the whole file.", schema: { type: "string", example: "bytes 0-1048575/5242880" } },
      "Accept-Ranges": { description: "Always `bytes`.", schema: { type: "string", enum: ["bytes"] } },
    },
    content: { "video/mp4": { schema: { type: "string", format: "binary" } } },
  })
  @ApiResponse({
    status: 416,
    type: ErrorResponse,
    description: "`validation_failed` (details: `range`, `unsatisfiable`): the part starts past the end of the file. `Content-Range` is `bytes */size`.",
    headers: { "Content-Range": { description: "`bytes */size`: the size of the whole file.", schema: { type: "string", example: "bytes */5242880" } } },
  })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store's pages show no such video." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async video(@CurrentStore() scope: StoreScope, @Param("fileId", ParseUUIDPipe) fileId: string, @Headers("range") range: string | undefined, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const found = await this.sites.video(scope, fileId, range).catch((error: unknown) => {
      if (error instanceof RangeNotSatisfiable) res.setHeader("Content-Range", `bytes */${error.sizeBytes}`);
      throw error;
    });
    if (!found) throw new NotFoundException();
    if (found.range) {
      res.status(HttpStatus.PARTIAL_CONTENT);
      res.setHeader("Content-Range", `bytes ${found.range.start}-${found.range.end}/${found.sizeBytes}`);
    }
    return new StreamableFile(found.stream, { type: found.mimeType, length: found.range ? found.range.end - found.range.start + 1 : found.sizeBytes });
  }
}

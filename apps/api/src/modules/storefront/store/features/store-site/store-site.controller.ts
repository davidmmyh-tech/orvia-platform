/** A store's site and its pictures, for the stores app to draw its pages (docs/features/sites/templates.md). */
import { Controller, Get, Header, NotFoundException, Param, ParseUUIDPipe, StreamableFile } from "@nestjs/common";
import { ApiHeader, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiSecurity, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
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
      "The sites app only. The bytes of a picture the store's pages show (one of the ids in the site's `pictures`), or of a 3D model they show (one of its `models`, a GLB file). Any other file of the workspace answers `not_found`. Until object storage serves public pictures (plan 10, stage 10), the sites app keeps what it reads here.",
  })
  @ApiOkResponse({ description: "The picture, or the model.", content: { "image/*": { schema: { type: "string", format: "binary" } }, "model/gltf-binary": { schema: { type: "string", format: "binary" } } } })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store's pages show no such picture." })
  @ApiServiceUnavailableResponse({ type: ErrorResponse, description: "`storage_unavailable`" })
  async picture(@CurrentStore() scope: StoreScope, @Param("fileId", ParseUUIDPipe) fileId: string): Promise<StreamableFile> {
    const found = await this.sites.picture(scope, fileId);
    if (!found) throw new NotFoundException();
    return new StreamableFile(found.bytes, { type: found.mimeType, length: found.bytes.length });
  }
}

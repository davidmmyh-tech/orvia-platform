/**
 * Which store a host belongs to (docs/features/sites/request-path.md). The sites app asks once per host
 * and remembers the answer; called before a store is known, so it carries no store id.
 */
import { Controller, Get, HttpStatus, Param } from "@nestjs/common";
import { ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME } from "@/common/security/internal-key";
import { StoreLookupDto, Stores } from "@/modules/core/sites/sites.module";
import { WithoutStore } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@Controller("storefront/stores")
export class FindBySlugController {
  constructor(private readonly stores: Stores) {}

  @Get("by-slug/:slug")
  @WithoutStore()
  @ApiOperation({
    operationId: "storefront_findStoreBySlug",
    summary: "What a slug leads to",
    description: "The sites app only, with the internal key. The slug is the first label of the host a visitor asked for. The answer says whether to show the store, the \"unavailable\" page, or to send the visitor to the store's new address. A text that is not a slug, a slug no store has, a draft's and a suspended store's are `store_not_found`.",
  })
  @ApiDataResponse(StoreLookupDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  async find(@Param("slug") slug: string): Promise<StoreLookupDto> {
    const store = await this.stores.bySlug(slug);
    if (!store) throw new AppException(ErrorCode.store_not_found, HttpStatus.NOT_FOUND, "Store not found");
    return store;
  }

  @Get("by-host/:hostname")
  @WithoutStore()
  @ApiOperation({
    operationId: "storefront_findStoreByHost",
    summary: "What a merchant's own hostname leads to",
    description: "The sites app only, with the internal key, for a host that is not under the stores domain. The answer is a slug's: `host` says where the store is now, and a visitor who asked for another host is sent there.",
  })
  @ApiDataResponse(StoreLookupDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  async findByHost(@Param("hostname") hostname: string): Promise<StoreLookupDto> {
    const store = await this.stores.byHost(hostname);
    if (!store) throw new AppException(ErrorCode.store_not_found, HttpStatus.NOT_FOUND, "Store not found");
    return store;
  }
}

/**
 * Which store a preview link leads to (docs/features/sites/preview.md). The sites app asks on
 * every preview page, so a reset link stops at once; called before a store is known, so it
 * carries no store id.
 */
import { Controller, Get, HttpStatus, Param } from "@nestjs/common";
import { ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME } from "@/common/security/internal-key";
import { StoreRefDto, Stores } from "@/modules/core/sites/sites.module";
import { WithoutStore } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@Controller("storefront/stores")
export class FindByPreviewController {
  constructor(private readonly stores: Stores) {}

  @Get("by-preview-token/:token")
  @WithoutStore()
  @ApiOperation({
    operationId: "storefront_findStoreByPreviewToken",
    summary: "The store behind a preview link",
    description: "The sites app only, with the internal key. Any store that is set up, published or not. A text that is not a token, or a token no store has (a reset one too), is `store_not_found`. Limited per visitor.",
  })
  @ApiDataResponse(StoreRefDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`" })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async find(@Param("token") token: string): Promise<StoreRefDto> {
    const store = await this.stores.byPreviewToken(token);
    if (!store) throw new AppException(ErrorCode.store_not_found, HttpStatus.NOT_FOUND, "Store not found");
    return store;
  }
}

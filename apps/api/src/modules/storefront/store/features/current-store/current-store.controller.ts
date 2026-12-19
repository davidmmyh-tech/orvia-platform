/** The store a request acts for (docs/features/sites/request-path.md): what a store's page starts from. */
import { Controller, Get } from "@nestjs/common";
import { ApiHeader, ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import { StoreRefDto, type StoreScope, Stores } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@Controller("storefront/store")
export class CurrentStoreController {
  constructor(private readonly stores: Stores) {}

  @Get()
  @ApiOperation({
    operationId: "storefront_currentStore",
    summary: "The request's store",
    description: "The sites app only, with the internal key and the store's id. Answers that store and no other: the id never comes from the path, the query or a body.",
  })
  @ApiDataResponse(StoreRefDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`store_not_found`: no store has this id." })
  current(@CurrentStore() scope: StoreScope): Promise<StoreRefDto> {
    return this.stores.current(scope);
  }
}

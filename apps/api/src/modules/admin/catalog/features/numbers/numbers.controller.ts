import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { CatalogNumbersDto, Catalogs } from "@/modules/core/commerce/commerce.module";

/** The catalog across every store, for staff (docs/features/commerce/catalog.md). Counts only: no product is read here. Staff admins. */
@ApiTags("catalog", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not a staff admin." })
@StaffOnly("admin")
@Controller("catalog")
export class CatalogNumbersController {
  constructor(private readonly catalogs: Catalogs) {}

  @Get("numbers")
  @ApiOperation({ operationId: "catalog_numbers", summary: "Numbers across every store's catalog", description: "Stores with products, products and how many are on a store or archived, variants, and variants on a store with none left to sell." })
  @ApiDataResponse(CatalogNumbersDto)
  numbers(): Promise<CatalogNumbersDto> {
    return this.catalogs.numbers();
  }
}

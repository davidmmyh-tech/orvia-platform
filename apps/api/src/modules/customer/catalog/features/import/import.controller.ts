import { Body, Controller, HttpCode, HttpStatus, Post, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiPayloadTooLargeResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ImportCheckDto, ImportedDto, ImportProductsDto, ProductImport, RunImportDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";
import { notSetUp, writeRefusals } from "../../shared/refusals";

const badFields = "`validation_failed`: details name `fields.<n>` (`unknown`, `repeated`, `column_only`: this field takes no default).";
const tooLarge = "`payload_too_large`: more than 6 MB of rows.";

/**
 * Products from a merchant's own file (docs/features/commerce/catalog.md, Importing products).
 * Everyone in the workspace may, as with adding one by hand.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/catalog/import")
export class ImportController {
  constructor(
    private readonly imported: ProductImport,
    private readonly stores: Stores,
  ) {}

  @Post("check")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_checkImport", summary: "What importing these rows would do", description: "Writes nothing. Says how many products would be added, which rows have a problem and why, and the batches to send the import in. A product with a problem is left out whole." })
  @ApiDataResponse(ImportCheckDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: badFields })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: tooLarge })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async check(@CurrentMember() caller: Membership, @Body() body: ImportProductsDto): Promise<ImportCheckDto> {
    await this.stores.assertOpen();
    return this.imported.check(caller.workspaceId!, body);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  // A file is sent in many small batches, one after the other.
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @UseInterceptors(CatalogChangedInterceptor)
  @ApiOperation({ operationId: "catalog_importProducts", summary: "Add products from rows", description: "One batch, as `catalog_checkImport` divided them, with the same fields. Only adds: a product already in the store is counted in `already` and not changed, so a batch may be sent again. A category that is named and does not exist is made." })
  @ApiDataResponse(ImportedDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: badFields })
  @ApiPayloadTooLargeResponse({ type: ErrorResponse, description: tooLarge })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async run(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: RunImportDto): Promise<ImportedDto> {
    await this.stores.assertOpen();
    return this.imported.run(caller.workspaceId!, body, user.id);
  }
}

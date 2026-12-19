import { Body, Controller, Param, ParseUUIDPipe, Put, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { ProductDetails, ProductDto, SaveBuyerFieldsDto, SaveSectionsDto, SaveSpecValuesDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

/**
 * What a product says beyond its variants, in the dashboard (docs/features/commerce/catalog.md):
 * its values for the store's specs, what it asks the shopper, and its formatted sections. Each
 * is the whole list, and each route answers the whole product as it is after the change.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: no such product in this workspace's store." })
@ApiConflictResponse({ type: ErrorResponse, description: `\`product_archived\`: restore it first. ${notSetUp}` })
@ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog/products/:productId")
export class DetailsController {
  constructor(
    private readonly details: ProductDetails,
    private readonly stores: Stores,
  ) {}

  @Put("specs")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_saveSpecValues", summary: "Save what a product states for the store's specs", description: "Each spec once, with the value its type takes. A spec left out, or sent empty, is not stated." })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `specs.<n>` (`unknown`, `repeated`, `too_long`, `not_a_number`, `not_a_choice`)." })
  async specs(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Body() body: SaveSpecValuesDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.details.saveSpecValues(caller.workspaceId!, productId, body, user.id);
  }

  @Put("buyer-fields")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_saveBuyerFields", summary: "Save what a product asks the shopper", description: "Up to 5 short questions asked when the product is added to the cart (an engraving, a note), in order." })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `fields` (`repeated`, or more than 5), `fields.<n>` (`unknown`) or `fields.<n>.label` (`required`)." })
  async buyerFields(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Body() body: SaveBuyerFieldsDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.details.saveBuyerFields(caller.workspaceId!, productId, body, user.id);
  }

  @Put("sections")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "catalog_saveSections",
    summary: "Save a product's formatted sections",
    description:
      "Up to 10, in the order the product's page shows them, each with a title and a formatted document per language. A document is a checked tree, never HTML: paragraphs, headings, lists, tables and pictures, with bold, italic and links; what the format does not name is refused or dropped, and a link is `https`, `mailto`, `tel` or a path of the store. A language left out keeps its document; null clears it.",
  })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description:
      "`validation_failed`: details name `sections` (`repeated`, or more than 10), `sections.<n>` (`unknown`), `sections.<n>.content` (`not_a_picture`: a picture that is no ready picture of the workspace) or `sections.<n>.content.<language>` (`not_a_document`, `unknown_node`, `unknown_mark`, `bad_link`, `bad_picture`, `bad_table`, `too_deep`, `too_long`, `too_many_nodes`, `too_many_pictures`).",
  })
  async sections(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Body() body: SaveSectionsDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.details.saveSections(caller.workspaceId!, productId, body, user.id);
  }
}

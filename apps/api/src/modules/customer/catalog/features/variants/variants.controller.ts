import { Body, Controller, Delete, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AddVariantDto, ProductDto, ProductVariants, SaveOptionsDto, UpdateVariantDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

const notFound = "`not_found`: no such product, or no such variant on it, in this workspace's store.";
const conflicts = `\`product_archived\`: restore it first. ${notSetUp}`;

/**
 * A product's options and variants in the dashboard (docs/features/commerce/catalog.md): the
 * combinations that exist, and each one's price, cost, stock and SKU. Every route answers the
 * whole product as it is after the change.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiNotFoundResponse({ type: ErrorResponse, description: notFound })
@ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog/products/:productId")
export class VariantsController {
  constructor(
    private readonly variants: ProductVariants,
    private readonly stores: Stores,
  ) {}

  @Put("options")
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "catalog_saveOptions",
    summary: "Save a product's options",
    description:
      "All of its options and their values, in order. A new option gives every variant its first value, and their stock stays. A value left out takes its variants with it. A new name or order changes no variant. With `allCombinations`, every combination that does not exist is made.",
  })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description:
      "`validation_failed`: details name `options` (`too_many`: more than 3; `in_stock`: a variant that would go has stock; `would_collide`: two variants would be the same without the option; `too_many_variants`: more than 100; `unknown`), `options.<n>.name` or `options.<n>.values.<m>.label` (`required`), `options.<n>.values` (`empty`, `too_many`).",
  })
  @ApiConflictResponse({ type: ErrorResponse, description: conflicts })
  async saveOptions(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Body() body: SaveOptionsDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.variants.saveOptions(caller.workspaceId!, productId, body, user.id);
  }

  @Post("variants")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_addVariant", summary: "Add a combination", description: "One value of each option. It starts from the first variant's prices, with no stock number (none to sell on a product already on the store)." })
  @ApiDataResponse(ProductDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `valueIds` (`one_of_each_option`, `exists`, `too_many_variants`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: conflicts })
  async add(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Body() body: AddVariantDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.variants.add(caller.workspaceId!, productId, body, user.id);
  }

  @Patch("variants/:variantId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_updateVariant", summary: "Change a variant's price, cost, stock, SKU or picture", description: "A field left out stays. `stock` is the number counted now, recorded as a movement. A change of price, sale price or cost writes an audit event." })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `sku` (`taken`), `salePrice` (`under_price`), `pictureFileId` (`not_a_picture`: not one of the product's), or a number out of bounds." })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`product_published\`: the price cannot be cleared while the product is on the store. ${conflicts}` })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMember() caller: Membership,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Param("variantId", ParseUUIDPipe) variantId: string,
    @Body() body: UpdateVariantDto,
  ): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.variants.update(caller.workspaceId!, productId, variantId, body, user.id);
  }

  @Delete("variants/:variantId")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_removeVariant", summary: "Remove a combination", description: "One the store no longer keeps. Refused while it has stock, and for a product's last one." })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `variant` (`in_stock`, `last`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: conflicts })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Param("variantId", ParseUUIDPipe) variantId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.variants.remove(caller.workspaceId!, productId, variantId, user.id);
  }
}

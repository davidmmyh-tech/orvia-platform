import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, StreamableFile, UseInterceptors } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { CreateProductDto, ListProductsDto, ProductDto, ProductExport, Products, ProductsPageDto, UpdateProductDto } from "@/modules/core/commerce/commerce.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { notSetUp, readRefusals, writeRefusals } from "../../shared/refusals";
import { CatalogChangedInterceptor } from "../../shared/catalog-changed.interceptor";

const noProduct = "`not_found`: no such product in this workspace's store.";
const archived = "`product_archived`: restore it first.";

/**
 * A store's products in the dashboard (docs/features/commerce/catalog.md). Everyone in the
 * workspace manages them. The API says whether a product is ready and what is missing.
 */
@ApiTags("catalog")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@UseInterceptors(CatalogChangedInterceptor)
@Controller("workspaces/:workspaceId/catalog/products")
export class ProductsController {
  constructor(
    private readonly products: Products,
    private readonly exported: ProductExport,
    private readonly stores: Stores,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_listProducts", summary: "The store's products", description: "Newest first, 30 a page. Narrowed by state or the archive, a category, low stock, or part of a title or SKU." })
  @ApiDataResponse(ProductsPageDto)
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async list(@CurrentMember() caller: Membership, @Query() query: ListProductsDto): Promise<ProductsPageDto> {
    await this.stores.assertOpen();
    return this.products.list(caller.workspaceId!, query);
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_createProduct", summary: "Add a product", description: "A draft with its one variant, no price and no stock number yet. With `fromBriefProductId` the brief product's name and description are copied once." })
  @ApiDataResponse(ProductDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `title` (`required`: in at least one language) or `fromBriefProductId` (`unknown`)." })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: CreateProductDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.create(caller.workspaceId!, body, user.id);
  }

  // Before `:productId`, which would take "export" as an id.
  @Get("export")
  @WorkspaceAccess("member")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @ApiOperation({ operationId: "catalog_exportProducts", summary: "Download the store's products", description: "A CSV file of every product, the archived ones too: a row per variant, with its texts in both languages, options, SKU, prices, cost, stock, categories, specs, sections as plain words and the ids of its pictures. The column names are fixed." })
  @ApiOkResponse({ description: "The CSV file, in UTF-8.", content: { "text/csv": { schema: { type: "string", format: "binary" } } } })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async exportAll(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<StreamableFile> {
    await this.stores.assertOpen();
    return new StreamableFile(await this.exported.open(caller.workspaceId!, user.id), { type: "text/csv; charset=utf-8", disposition: 'attachment; filename="products.csv"' });
  }

  @Get(":productId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_getProduct", summary: "One product", description: "With its options, its variants (price, sale price, cost, what is kept per unit, stock), pictures and categories, its state and what is missing." })
  @ApiDataResponse(ProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: readRefusals })
  async get(@CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.get(caller.workspaceId!, productId);
  }

  @Patch(":productId")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_updateProduct", summary: "Change a product's texts, address, pictures or categories", description: "A field left out stays; `pictures` and `categoryIds` are the whole list each time." })
  @ApiDataResponse(ProductDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: details name `slug` (`invalid`, `taken`), `pictures` (`repeated`), `pictures.<n>` (`not_a_picture`) or `categoryIds` (`unknown`)." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: `${archived} \`product_published\`: the title cannot be emptied while the product is on the store. ${notSetUp}` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async update(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string, @Body() body: UpdateProductDto): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.update(caller.workspaceId!, productId, body, user.id);
  }

  @Post(":productId/publish")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_publishProduct", summary: "Put a product on the store", description: "Only a product with nothing missing. Writes an audit event. Publishing one that is already on the store changes nothing." })
  @ApiDataResponse(ProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: `\`product_not_ready\`: details name what is missing (\`currency\`, \`title\`, \`price\`, \`stock\`). ${archived} ${notSetUp}` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async publish(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.publish(caller.workspaceId!, productId, user.id);
  }

  @Post(":productId/unpublish")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_unpublishProduct", summary: "Take a product off the store", description: "Nothing is deleted. Writes an audit event." })
  @ApiDataResponse(ProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async unpublish(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.unpublish(caller.workspaceId!, productId, user.id);
  }

  @Post(":productId/archive")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_archiveProduct", summary: "Archive a product", description: "Off the store and out of the lists, with everything kept. Writes an audit event." })
  @ApiDataResponse(ProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async archive(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.archive(caller.workspaceId!, productId, true, user.id);
  }

  @Post(":productId/restore")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_restoreProduct", summary: "Bring an archived product back", description: "As it was, off the store. Writes an audit event." })
  @ApiDataResponse(ProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async restore(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.archive(caller.workspaceId!, productId, false, user.id);
  }

  @Post(":productId/duplicate")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_duplicateProduct", summary: "Copy a product", description: "A draft with the same texts, options, variants, prices, pictures and categories, on its own address, with no SKU and no stock number." })
  @ApiDataResponse(ProductDto, { status: HttpStatus.CREATED })
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async duplicate(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<ProductDto> {
    await this.stores.assertOpen();
    return this.products.duplicate(caller.workspaceId!, productId, user.id);
  }

  @Delete(":productId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "catalog_deleteProduct", summary: "Delete a product", description: "For good, with its variants and their stock record. Writes an audit event." })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponse, description: noProduct })
  @ApiConflictResponse({ type: ErrorResponse, description: notSetUp })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("productId", ParseUUIDPipe) productId: string): Promise<void> {
    await this.stores.assertOpen();
    await this.products.remove(caller.workspaceId!, productId, user.id);
  }
}

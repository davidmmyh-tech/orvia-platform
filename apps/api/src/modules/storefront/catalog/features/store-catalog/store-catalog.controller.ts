/** A store's products, for the stores app to draw its catalog pages (docs/features/commerce/storefront-catalog.md). */
import { Controller, Get, NotFoundException, Param, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiHeader, ApiNotFoundResponse, ApiOperation, ApiSecurity, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { INTERNAL_KEY_SCHEME, STORE_ID_HEADER } from "@/common/security/internal-key";
import {
  ListStoreProductsDto,
  SEARCHES_PER_MINUTE,
  SearchStoreProductsDto,
  searchWords,
  StoreCatalog,
  StoreCatalogAddressesDto,
  StoreCatalogDto,
  StoreProductDto,
  StoreProductsDto,
  StoreShelvesDto,
} from "@/modules/core/commerce/commerce.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";
import { CurrentStore } from "@/modules/storefront/access/access.module";

const shownOnly = "Only products that are published and not archived. Published store or not: the sites app decides who sees it.";

@ApiTags("storefront")
@ApiSecurity(INTERNAL_KEY_SCHEME)
@ApiHeader({ name: STORE_ID_HEADER, required: true, description: "The store the sites app resolved from the host. Read only next to a valid internal key." })
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: the internal key is missing or wrong." })
@Controller("storefront/catalog")
export class StoreCatalogController {
  constructor(private readonly catalog: StoreCatalog) {}

  @Get()
  @ApiOperation({
    operationId: "storefront_catalog",
    summary: "The request's store's catalog",
    description: "The sites app only. The currency, the categories that have a shown product, and the specs a list is narrowed by.",
  })
  @ApiDataResponse(StoreCatalogDto)
  get(@CurrentStore() scope: StoreScope): Promise<StoreCatalogDto> {
    return this.catalog.catalog(scope);
  }

  @Get("products")
  @ApiOperation({
    operationId: "storefront_listProducts",
    summary: "One page of the store's products",
    description: `The sites app only. The whole store or one category, 24 a page, narrowed by price, by specs' choices and to what is on sale, sorted. ${shownOnly} A product none of whose variants can be bought stays in the list, marked.`,
  })
  @ApiDataResponse(StoreProductsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`sort`, `priceMin`, `priceMax`, `spec`, `page`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store has no such category." })
  async list(@CurrentStore() scope: StoreScope, @Query() query: ListStoreProductsDto): Promise<StoreProductsDto> {
    const page = await this.catalog.products(scope, query);
    if (!page) throw new NotFoundException();
    return page;
  }

  @Get("shelves")
  @ApiOperation({
    operationId: "storefront_shelves",
    summary: "The store's home page shelves",
    description: `The sites app only, for a template that shows them. The first 10 categories with the first 12 products of each, and the first 12 products on sale. ${shownOnly}`,
  })
  @ApiDataResponse(StoreShelvesDto)
  shelves(@CurrentStore() scope: StoreScope): Promise<StoreShelvesDto> {
    return this.catalog.shelves(scope);
  }

  @Get("search")
  @Throttle({ default: { limit: SEARCHES_PER_MINUTE, ttl: 60_000 } })
  @ApiOperation({
    operationId: "storefront_searchProducts",
    summary: "Search the store's products",
    description: `The sites app only, for a shopper: its answer is never kept, so limited per shopper and store (30 a minute). Titles in both languages and SKUs, by trigram, with no stemming; under 2 letters finds nothing. Narrowed and sorted like a list. ${shownOnly}`,
  })
  @ApiDataResponse(StoreProductsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`q`, and a list's own)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store has no such category." })
  @ApiTooManyRequestsResponse({ type: ErrorResponse, description: "`rate_limited`" })
  async search(@CurrentStore() scope: StoreScope, @Query() query: SearchStoreProductsDto): Promise<StoreProductsDto> {
    const words = searchWords(query.q);
    if (words === null) return { items: [], total: 0, page: 1, pages: 1, pictureFacts: {} };
    const page = await this.catalog.products(scope, query, words);
    if (!page) throw new NotFoundException();
    return page;
  }

  @Get("addresses")
  @ApiOperation({ operationId: "storefront_catalogAddresses", summary: "What the store's sitemap lists from its catalog", description: "The sites app only. Each shown product's key, slug and last change (the newest 5,000), and each category that has one." })
  @ApiDataResponse(StoreCatalogAddressesDto)
  addresses(@CurrentStore() scope: StoreScope): Promise<StoreCatalogAddressesDto> {
    return this.catalog.addresses(scope);
  }

  @Get("products/:key")
  @ApiOperation({
    operationId: "storefront_product",
    summary: "One product, by the key in its address",
    description: `The sites app only. The key is the 8 letters that end the product's address (the start of its id), so the address keeps working after a rename: the answer's \`slug\` is the one it has now, and the sites app sends an address with another on to it. Every variant with what it sells at and whether it can be bought; never a cost, a SKU or a stock number. ${shownOnly}`,
  })
  @ApiDataResponse(StoreProductDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: the store shows no product with this key." })
  async product(@CurrentStore() scope: StoreScope, @Param("key") key: string): Promise<StoreProductDto> {
    const product = await this.catalog.product(scope, key);
    if (!product) throw new NotFoundException();
    return product;
  }
}

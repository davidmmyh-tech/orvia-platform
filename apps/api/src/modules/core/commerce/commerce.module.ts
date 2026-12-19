import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { Catalogs } from "./domain/catalogs";
import { Categories } from "./domain/categories";
import { ProductDetails } from "./domain/product-details";
import { DRAFT_PRODUCT_QUEUE } from "./domain/product-draft-rules";
import { ProductDrafts } from "./domain/product-drafts";
import { ProductVariants } from "./domain/product-variants";
import { Products } from "./domain/products";
import { Specs } from "./domain/specs";
import { StoreCatalog } from "./domain/store-catalog";

/** Public surface for other modules (they import only this file). */
export { Catalogs } from "./domain/catalogs";
export { Categories } from "./domain/categories";
export { Products } from "./domain/products";
export { ProductVariants } from "./domain/product-variants";
export { ProductDetails } from "./domain/product-details";
export { Specs } from "./domain/specs";
export { ProductDrafts } from "./domain/product-drafts";
export { ApproveDraftDto, AskDraftsDto, DraftNumbersDto, ProductDraftDto, ProductDraftsDto, RedoDraftDto } from "./domain/product-draft.dto";
export {
  AddVariantDto,
  CatalogDto,
  CatalogNumbersDto,
  OrderSpecsDto,
  SaveBuyerFieldsDto,
  SaveSectionsDto,
  SaveSpecDto,
  SaveSpecValuesDto,
  SpecDto,
  CategoryDto,
  CreateProductDto,
  ListProductsDto,
  OrderCategoriesDto,
  ProductDto,
  ProductsPageDto,
  SaveCatalogDto,
  SaveCategoryDto,
  SaveOptionsDto,
  UpdateProductDto,
  UpdateVariantDto,
} from "./domain/catalog.dto";
export { StoreCatalog } from "./domain/store-catalog";
export { ListStoreProductsDto, SearchStoreProductsDto, StoreCatalogAddressesDto, StoreCatalogDto, StoreProductDto, StoreProductsDto } from "./domain/store-catalog.dto";
export { searchWords, SEARCHES_PER_MINUTE } from "./domain/store-catalog-rules";
export { commerceRules } from "./retention";

/**
 * A store's catalog (docs/features/commerce/catalog.md): products, their options and variants,
 * stock and categories. No controllers: the dashboard's routes are in `modules/customer/catalog`.
 */
@Module({
  imports: [BullModule.registerQueue({ name: DRAFT_PRODUCT_QUEUE }), BriefModule, FilesModule, AiModule, SitesModule],
  providers: [Catalogs, Products, ProductVariants, ProductDetails, Categories, Specs, ProductDrafts, StoreCatalog],
  exports: [Catalogs, Products, ProductVariants, ProductDetails, Categories, Specs, ProductDrafts, StoreCatalog],
})
export class CommerceModule {}

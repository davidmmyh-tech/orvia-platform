import { Module } from "@nestjs/common";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { Catalogs } from "./domain/catalogs";
import { Categories } from "./domain/categories";
import { ProductDetails } from "./domain/product-details";
import { ProductVariants } from "./domain/product-variants";
import { Products } from "./domain/products";
import { Specs } from "./domain/specs";

/** Public surface for other modules (they import only this file). */
export { Catalogs } from "./domain/catalogs";
export { Categories } from "./domain/categories";
export { Products } from "./domain/products";
export { ProductVariants } from "./domain/product-variants";
export { ProductDetails } from "./domain/product-details";
export { Specs } from "./domain/specs";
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
export { commerceRules } from "./retention";

/**
 * A store's catalog (docs/features/commerce/catalog.md): products, their options and variants,
 * stock and categories. No controllers: the dashboard's routes are in `modules/customer/catalog`.
 */
@Module({
  imports: [BriefModule, FilesModule],
  providers: [Catalogs, Products, ProductVariants, ProductDetails, Categories, Specs],
  exports: [Catalogs, Products, ProductVariants, ProductDetails, Categories, Specs],
})
export class CommerceModule {}

import { BullModule } from "@nestjs/bullmq";
import { DraftProposals } from "./domain/draft-proposals";
import { StoreReaders } from "./domain/store-readers";
import { CatalogOnFacts } from "./domain/catalog-on-facts";
import { FirstProductPhotos } from "./domain/first-product-photos";
import { TeamModule } from "@/modules/core/team/team.module";
import { ProductDraftFeedback } from "./domain/product-draft-feedback";
import { Module } from "@nestjs/common";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { OutboxModule } from "@/modules/core/outbox/outbox.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { SocialModule } from "@/modules/core/social/social.module";
import { Catalogs } from "./domain/catalogs";
import { Categories } from "./domain/categories";
import { ProductDetails } from "./domain/product-details";
import { DRAFT_PRODUCT_QUEUE } from "./domain/product-draft-rules";
import { ProductDrafts } from "./domain/product-drafts";
import { DraftsWaiting } from "./domain/drafts-waiting";
import { StoreSuggestions } from "./domain/store-suggestions";
import { ProductVariants } from "./domain/product-variants";
import { ProductExport } from "./domain/product-export";
import { ProductImport } from "./domain/product-import";
import { Products } from "./domain/products";
import { Specs } from "./domain/specs";
import { StoreCatalog } from "./domain/store-catalog";
import { Carts } from "./domain/carts";
import { OrderLimits } from "./domain/order-limits";
import { MerchantOrders } from "./domain/merchant-orders";
import { OrderEdits } from "./domain/order-edits";
import { OrderEmails } from "./domain/order-emails";
import { OrderFlow } from "./domain/order-flow";
import { Orders } from "./domain/orders";
import { Revenue } from "./domain/revenue";
import { Sales } from "./domain/sales";
import { Discounts } from "./domain/discounts";
import { ShopperAccounts } from "./domain/shopper-accounts";
import { ShopperSessionStore } from "./domain/shopper-sessions";
import { MissedSearches } from "./domain/missed-searches";
import { StoreVisits } from "./domain/store-visits";
import { TrackedLinks } from "./domain/tracked-links";
import { Shipping } from "./domain/shipping";
import { GatewayAccounts } from "./domain/gateway-accounts";
import { OnlinePayments } from "./domain/online-payments";
import { FlagsModule } from "@/modules/core/flags/flags.module";

/** Public surface for other modules (they import only this file). */
export { Catalogs } from "./domain/catalogs";
export { freeSlug, isCatalogSlug, slugFrom, STORE_COUNTRY, textOf, tidyText } from "./domain/catalog-rules";
export { Categories } from "./domain/categories";
export { ProductExport } from "./domain/product-export";
export { ProductImport } from "./domain/product-import";
export { ImportCheckDto, ImportedDto, ImportProductsDto, RunImportDto } from "./domain/product-import.dto";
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
export { ListStoreProductsDto, SearchStoreProductsDto, StoreCatalogAddressesDto, StoreCatalogDto, StoreProductCardDto, StoreProductDto, StoreProductsDto, StoreShelvesDto } from "./domain/store-catalog.dto";
export { searchWords, SEARCHES_PER_MINUTE } from "./domain/store-catalog-rules";
export { commerceRules } from "./retention";
export { type CartKey, Carts } from "./domain/carts";
export { hashSecret, isSecret, newSecret } from "./domain/secrets";
export { Orders } from "./domain/orders";
export { Shipping } from "./domain/shipping";
export { MerchantOrders } from "./domain/merchant-orders";
export { OrderFlow } from "./domain/order-flow";
export { OrderEdits } from "./domain/order-edits";
export { Discounts } from "./domain/discounts";
export { ApplyCodeDto, DiscountDto, DiscountInputDto, DiscountsDto } from "./domain/discounts.dto";
export { type Shopper, ShopperAccounts } from "./domain/shopper-accounts";
export { AskCodeDto, FindShopperDto, SaveAddressDto, ShopperAccountDto, ShopperExportDto, SignedInDto, ShopperSignInDto, StaffShopperDto } from "./domain/shopper-accounts.dto";
export { Revenue } from "./domain/revenue";
export { RevenueDto, SetCampaignCostDto } from "./domain/revenue.dto";
export { Sales } from "./domain/sales";
export { GatewayAccounts } from "./domain/gateway-accounts";
export { type MessageOutcome, OnlinePayments } from "./domain/online-payments";
export { ConnectGatewayDto, OnlinePaymentNumbersDto, PaymentSettingsDto } from "./domain/online-payment.dto";
export { MissedSearches } from "./domain/missed-searches";
export { StoreVisits } from "./domain/store-visits";
export { TrackedLinks } from "./domain/tracked-links";
export { StoreLinksDto, StoreLinksQueryDto } from "./domain/tracked-links.dto";
export { CountMissedSearchDto, CountVisitDto, SalesDto, SalesQueryDto } from "./domain/sales.dto";
export { VISIT_PAGES, type VisitPage } from "./domain/sales-rules";
export {
  EditOrderDto,
  ListOrdersDto,
  ListShoppersDto,
  MerchantOrderDto,
  MoveOrderDto,
  OrderCountsDto,
  OrdersPageDto,
  SetCourierDto,
  SetMerchantNoteDto,
  SetPaymentDto,
  ShoppersPageDto,
  TypedOrderDto,
  TypeOrderDto,
} from "./domain/orders.dto";
export { CART_CHANGES_PER_MINUTE, ORDERS_PER_IP_HOUR } from "./domain/checkout-rules";
export {
  AddToCartDto,
  CartDto,
  CartQueryDto,
  ChangeCartLineDto,
  CheckoutNumbersDto,
  CheckoutSettingsDto,
  OrderSummaryDto,
  OrderTokenQueryDto,
  PlacedOrderDto,
  PlaceOrderDto,
  SaveOrderChatDto,
  SaveShippingDto,
} from "./domain/checkout.dto";

/**
 * A store's catalog (docs/features/commerce/catalog.md): products, their options and variants,
 * stock and categories; its shipping, carts and orders (commerce/checkout.md, orders.md); its sales and visits (sales.md) and where they come from (tracked-links.md); its shoppers' accounts (shopper-accounts.md); and its online payments (online-payment.md). No controllers: the dashboard's routes are in `modules/customer/catalog`.
 */
@Module({
  imports: [BullModule.registerQueue({ name: DRAFT_PRODUCT_QUEUE }), BriefModule, FilesModule, AiModule, SitesModule, NotificationsModule, OutboxModule, FlagsModule, SocialModule, TeamModule],
  providers: [CatalogOnFacts, FirstProductPhotos, Catalogs, Products, ProductExport, ProductImport, ProductVariants, ProductDetails, Categories, Specs, ProductDrafts, StoreCatalog, Shipping, Carts, Orders, OrderLimits, OrderEmails, MerchantOrders, OrderFlow, OrderEdits, TrackedLinks, StoreVisits, MissedSearches, Sales, Revenue, Discounts, ShopperSessionStore, ShopperAccounts, GatewayAccounts, OnlinePayments, ProductDraftFeedback, StoreReaders, DraftProposals, DraftsWaiting, StoreSuggestions],
  exports: [GatewayAccounts, OnlinePayments, Catalogs, Products, ProductExport, ProductImport, ProductVariants, ProductDetails, Categories, Specs, ProductDrafts, StoreCatalog, Shipping, Carts, Orders, MerchantOrders, OrderFlow, OrderEdits, TrackedLinks, StoreVisits, MissedSearches, Sales, Revenue, Discounts, ShopperAccounts],
})
export class CommerceModule {}

import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the catalog module (commerce/catalog.md). Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type Catalog = Schemas["CatalogDto"];
export type CatalogBody = Schemas["SaveCatalogDto"];
export type LocalText = Schemas["LocalTextDto"];
export type Product = Schemas["ProductDto"];
export type ProductSummary = Schemas["ProductSummaryDto"];
export type ProductsPage = Schemas["ProductsPageDto"];
export type ProductState = Schemas["ProductState"];
export type ProductMissing = Schemas["ProductMissing"];
/** What the list can be narrowed to: a state, or the archived ones (the list call's `filter`, which the type check holds this to). */
export type ProductFilter = ProductState | "archived";
export type ProductBody = Schemas["UpdateProductDto"];
export type ProductOption = Schemas["ProductOptionDto"];
export type ProductVariant = Schemas["ProductVariantDto"];
export type OptionsBody = Schemas["SaveOptionsDto"];
export type VariantBody = Schemas["UpdateVariantDto"];
export type Category = Schemas["CategoryDto"];
export type PaymentSettings = Schemas["PaymentSettingsDto"];
export type OfferedGateway = Schemas["OfferedGatewayDto"];
export type ConnectedGateway = Schemas["ConnectedGatewayDto"];
export type Spec = Schemas["SpecDto"];
export type SpecType = Schemas["SpecType"];
export type SpecBody = Schemas["SaveSpecDto"];
export type SpecValue = Schemas["SpecValueDto"];
export type SpecValueInput = Schemas["SpecValueInputDto"];
export type BuyerField = Schemas["BuyerFieldDto"];
export type BuyerFieldInput = Schemas["BuyerFieldInputDto"];
export type ProductSection = Schemas["ProductSectionDto"];
export type SectionInput = Schemas["SectionInputDto"];
export type ImportBody = Schemas["ImportProductsDto"];
export type ImportCheck = Schemas["ImportCheckDto"];
export type ImportProblem = Schemas["ImportProblemDto"];
export type StoreLanguage = Catalog["languages"][number];
export type CheckoutSettings = Schemas["CheckoutSettingsDto"];
export type ShippingWay = Schemas["ShippingWayDto"];
export type ShippingWayInput = Schemas["ShippingWayInputDto"];
export type ShippingKind = Schemas["ShippingKind"];

export interface ProductsFilter {
  filter?: ProductFilter;
  categoryId?: string;
  low?: boolean;
  q: string;
}

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const product = (workspaceId: string, productId: string) => ({ params: { path: { workspaceId, productId } } });

export async function getCatalog(workspaceId: string, signal?: AbortSignal): Promise<Catalog> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog", { ...at(workspaceId), signal }));
}

export async function saveCatalog(workspaceId: string, body: CatalogBody): Promise<Catalog> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog", { ...at(workspaceId), body }));
}

/** What importing these rows would do; writes nothing. */
export async function checkImport(workspaceId: string, body: ImportBody): Promise<ImportCheck> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/import/check", { ...at(workspaceId), body }));
}

/** Adds one batch of a file's products, as the check divided them. */
export async function importProducts(workspaceId: string, body: Schemas["RunImportDto"]): Promise<Schemas["ImportedDto"]> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/import", { ...at(workspaceId), body }));
}

/** Every product of the store as a CSV file. */
export async function exportProducts(workspaceId: string): Promise<Blob> {
  const answer = await api.GET("/v1/workspaces/{workspaceId}/catalog/products/export", { ...at(workspaceId), parseAs: "blob" });
  // A file is not in `{ data }`: unwrap is asked only to throw what was refused.
  unwrap(answer);
  return answer.data!;
}

export async function listProducts(workspaceId: string, filter: ProductsFilter, cursor: string | undefined, signal?: AbortSignal): Promise<ProductsPage> {
  const query = { filter: filter.filter, categoryId: filter.categoryId, low: filter.low ? ("true" as const) : undefined, q: filter.q || undefined, cursor };
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/products", { params: { path: { workspaceId }, query }, signal }));
}

export async function createProduct(workspaceId: string, title: Partial<LocalText>): Promise<Product> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products", { ...at(workspaceId), body: { title } }));
}

export async function getProduct(workspaceId: string, productId: string, signal?: AbortSignal): Promise<Product> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/products/{productId}", { ...product(workspaceId, productId), signal }));
}

export async function updateProduct(workspaceId: string, productId: string, body: ProductBody): Promise<Product> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/catalog/products/{productId}", { ...product(workspaceId, productId), body }));
}

export async function deleteProduct(workspaceId: string, productId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/catalog/products/{productId}", product(workspaceId, productId)));
}

/** A change of a product's state, or a copy of it: each answers the product as it is after. */
export const PRODUCT_ACTIONS = ["publish", "unpublish", "archive", "restore", "duplicate"] as const;
export type ProductAction = (typeof PRODUCT_ACTIONS)[number];

export async function actOnProduct(workspaceId: string, productId: string, action: ProductAction): Promise<Product> {
  const where = product(workspaceId, productId);
  switch (action) {
    case "publish":
      return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products/{productId}/publish", where));
    case "unpublish":
      return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products/{productId}/unpublish", where));
    case "archive":
      return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products/{productId}/archive", where));
    case "restore":
      return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products/{productId}/restore", where));
    case "duplicate":
      return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products/{productId}/duplicate", where));
  }
}

export async function saveOptions(workspaceId: string, productId: string, body: OptionsBody): Promise<Product> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/products/{productId}/options", { ...product(workspaceId, productId), body }));
}

export async function addVariant(workspaceId: string, productId: string, valueIds: string[]): Promise<Product> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/products/{productId}/variants", { ...product(workspaceId, productId), body: { valueIds } }));
}

export async function updateVariant(workspaceId: string, productId: string, variantId: string, body: VariantBody): Promise<Product> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/catalog/products/{productId}/variants/{variantId}", { params: { path: { workspaceId, productId, variantId } }, body }));
}

export async function removeVariant(workspaceId: string, productId: string, variantId: string): Promise<Product> {
  return unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/catalog/products/{productId}/variants/{variantId}", { params: { path: { workspaceId, productId, variantId } } }));
}

export async function saveSpecValues(workspaceId: string, productId: string, specs: SpecValueInput[]): Promise<Product> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/products/{productId}/specs", { ...product(workspaceId, productId), body: { specs } }));
}

export async function saveBuyerFields(workspaceId: string, productId: string, fields: BuyerFieldInput[]): Promise<Product> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/products/{productId}/buyer-fields", { ...product(workspaceId, productId), body: { fields } }));
}

export async function saveSections(workspaceId: string, productId: string, sections: SectionInput[]): Promise<Product> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/products/{productId}/sections", { ...product(workspaceId, productId), body: { sections } }));
}

export async function listCategories(workspaceId: string, signal?: AbortSignal): Promise<Category[]> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/categories", { ...at(workspaceId), signal }));
}

export async function createCategory(workspaceId: string, name: Partial<LocalText>): Promise<Category> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/categories", { ...at(workspaceId), body: { name } }));
}

export async function updateCategory(workspaceId: string, categoryId: string, name: Partial<LocalText>): Promise<Category> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/catalog/categories/{categoryId}", { params: { path: { workspaceId, categoryId } }, body: { name } }));
}

export async function deleteCategory(workspaceId: string, categoryId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/catalog/categories/{categoryId}", { params: { path: { workspaceId, categoryId } } }));
}

export async function orderCategories(workspaceId: string, ids: string[]): Promise<Category[]> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/categories/order", { ...at(workspaceId), body: { ids } }));
}

export async function listSpecs(workspaceId: string, signal?: AbortSignal): Promise<Spec[]> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/specs", { ...at(workspaceId), signal }));
}

export async function createSpec(workspaceId: string, body: SpecBody): Promise<Spec> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/specs", { ...at(workspaceId), body }));
}

export async function updateSpec(workspaceId: string, specId: string, body: SpecBody): Promise<Spec> {
  return unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/catalog/specs/{specId}", { params: { path: { workspaceId, specId } }, body }));
}

export async function deleteSpec(workspaceId: string, specId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/catalog/specs/{specId}", { params: { path: { workspaceId, specId } } }));
}

export async function orderSpecs(workspaceId: string, ids: string[]): Promise<Spec[]> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/specs/order", { ...at(workspaceId), body: { ids } }));
}

/** The Store manager's drafts (commerce/store-manager.md). */
export type ProductDraft = Schemas["ProductDraftDto"];
export type ProductProposal = Schemas["ProductProposalDto"];
export type DraftAsk = Schemas["DraftAskDto"];
export type DraftGroup = Schemas["ProductDraftGroup"];
export type DraftError = Schemas["ProductDraftError"];
export type DraftMissing = Schemas["ProductDraftMissing"];
export type DraftApproval = Schemas["ApproveDraftDto"];

const draft = (workspaceId: string, draftId: string) => ({ params: { path: { workspaceId, draftId } } });

export async function listDrafts(workspaceId: string, signal?: AbortSignal): Promise<ProductDraft[]> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/drafts", { ...at(workspaceId), signal })).items;
}

/** One draft, decided or not: the list holds only the ones that wait. */
export async function getDraft(workspaceId: string, draftId: string, signal?: AbortSignal): Promise<ProductDraft> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/drafts/{draftId}", { ...draft(workspaceId, draftId), signal }));
}

export async function askDrafts(workspaceId: string, items: DraftAsk[]): Promise<ProductDraft[]> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/drafts", { ...at(workspaceId), body: { items } })).items;
}

export async function redoDraft(workspaceId: string, draftId: string, group: DraftGroup, note: string): Promise<ProductDraft> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/drafts/{draftId}/redo", { ...draft(workspaceId, draftId), body: { group, note: note || undefined } }));
}

export async function approveDraft(workspaceId: string, draftId: string, body: DraftApproval): Promise<Product> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/drafts/{draftId}/approve", { ...draft(workspaceId, draftId), body }));
}

export async function discardDraft(workspaceId: string, draftId: string): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/catalog/drafts/{draftId}/discard", draft(workspaceId, draftId)));
}

export async function getShipping(workspaceId: string, signal?: AbortSignal): Promise<CheckoutSettings> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/shipping", { ...at(workspaceId), signal }));
}

/** The whole list, in order: a way left out is removed. */
export async function saveShipping(workspaceId: string, ways: ShippingWayInput[]): Promise<CheckoutSettings> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/shipping", { ...at(workspaceId), body: { ways } }));
}

/** The store's own gateway, for paying online (commerce/online-payment.md). The owner and admins only; no answer ever holds a secret key. */
export async function getPayments(workspaceId: string, signal?: AbortSignal): Promise<PaymentSettings> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/catalog/payments", { ...at(workspaceId), signal }));
}

/** Tested with the gateway before it is kept. */
export async function connectGateway(workspaceId: string, gateway: string, keys: Record<string, string>): Promise<PaymentSettings> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/payments", { ...at(workspaceId), body: { gateway, keys } }));
}

export async function disconnectGateway(workspaceId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/catalog/payments", at(workspaceId)));
}

export async function saveOrderChat(workspaceId: string, phone: string | null): Promise<CheckoutSettings> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/catalog/shipping/order-chat", { ...at(workspaceId), body: { phone } }));
}

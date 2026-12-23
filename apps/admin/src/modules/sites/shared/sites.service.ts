import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the sites module. Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type AccountWebsites = Schemas["AccountWebsitesDto"];
export type WorkspaceWebsiteRow = Schemas["WorkspaceWebsiteRowDto"];
export type GiveWebsiteBody = Schemas["GiveWebsiteDto"];
export type StoreState = Schemas["StoreState"];

export async function getAccountWebsites(accountId: string, signal?: AbortSignal): Promise<AccountWebsites> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}/websites", { params: { path: { accountId } }, signal }));
}

export async function giveWebsite(accountId: string, workspaceId: string, body: GiveWebsiteBody): Promise<AccountWebsites> {
  return unwrap(await api.PUT("/v1/admin/customer-accounts/{accountId}/websites/{workspaceId}", { params: { path: { accountId, workspaceId } }, body }));
}

export type AdminStore = Schemas["AdminStoreDto"];
export type AdminStoresPage = Schemas["AdminStoresPageDto"];
export type StoreListFilter = Schemas["StoreListFilter"];
export type StoreNumbers = Schemas["StoreNumbersDto"];
export type StoreReport = Schemas["StoreReportDto"];
export type StoreReportsPage = Schemas["StoreReportsPageDto"];
export type StoreReportReason = Schemas["StoreReportReason"];
export type StoreReportStatus = Schemas["StoreReportStatus"];

export async function listStores(filter: StoreListFilter, q: string | undefined, cursor: string | undefined, signal?: AbortSignal): Promise<AdminStoresPage> {
  return unwrap(await api.GET("/v1/admin/stores", { params: { query: { filter, q, cursor } }, signal }));
}

export async function getStoreNumbers(signal?: AbortSignal): Promise<StoreNumbers> {
  return unwrap(await api.GET("/v1/admin/stores/numbers", { signal }));
}

export type CatalogNumbers = components["schemas"]["CatalogNumbersDto"];

/** Counts across every store's catalog. */
export async function getCatalogNumbers(signal?: AbortSignal): Promise<CatalogNumbers> {
  return unwrap(await api.GET("/v1/admin/catalog/numbers", { signal }));
}

export async function suspendStore(storeId: string, suspended: boolean, reason: string): Promise<AdminStore> {
  return unwrap(await api.PUT("/v1/admin/stores/{storeId}/suspension", { params: { path: { storeId } }, body: { suspended, reason } }));
}

export async function takeBackAddress(storeId: string, reason: string): Promise<AdminStore> {
  return unwrap(await api.POST("/v1/admin/stores/{storeId}/address/take-back", { params: { path: { storeId } }, body: { reason } }));
}

export async function listStoreReports(status: StoreReportStatus, cursor: string | undefined, signal?: AbortSignal): Promise<StoreReportsPage> {
  return unwrap(await api.GET("/v1/admin/store-reports", { params: { query: { status, cursor } }, signal }));
}

export async function closeStoreReport(reportId: string): Promise<StoreReport> {
  return unwrap(await api.POST("/v1/admin/store-reports/{reportId}/close", { params: { path: { reportId } } }));
}

export type CheckoutNumbers = components["schemas"]["CheckoutNumbersDto"];
export type PaymentNumbers = components["schemas"]["OnlinePaymentNumbersDto"];

/** Carts and orders across every store (commerce/checkout.md). */
export async function getPaymentNumbers(signal?: AbortSignal): Promise<PaymentNumbers> {
  return unwrap(await api.GET("/v1/admin/catalog/payments/numbers", { signal }));
}

export async function getCheckoutNumbers(signal?: AbortSignal): Promise<CheckoutNumbers> {
  return unwrap(await api.GET("/v1/admin/catalog/checkout/numbers", { signal }));
}

export type OwnDomain = Schemas["OwnDomainDto"];
export type ConnectedDomain = Schemas["ConnectedDomainDto"];
export type DomainNumbers = Schemas["DomainNumbersDto"];

/** Stores at their merchants' own domains (sites/own-domains.md). */
export async function getDomainNumbers(signal?: AbortSignal): Promise<DomainNumbers> {
  return unwrap(await api.GET("/v1/admin/stores/domain-numbers", { signal }));
}

export async function getStoreDomain(storeId: string, signal?: AbortSignal): Promise<OwnDomain> {
  return unwrap(await api.GET("/v1/admin/stores/{storeId}/domain", { params: { path: { storeId } }, signal }));
}

export async function connectStoreDomain(storeId: string, body: { hostname: string; reason: string }): Promise<OwnDomain> {
  return unwrap(await api.PUT("/v1/admin/stores/{storeId}/domain", { params: { path: { storeId } }, body }));
}

export async function checkStoreDomain(storeId: string): Promise<OwnDomain> {
  return unwrap(await api.POST("/v1/admin/stores/{storeId}/domain/check", { params: { path: { storeId } } }));
}

export async function removeStoreDomain(storeId: string, reason: string): Promise<OwnDomain> {
  return unwrap(await api.POST("/v1/admin/stores/{storeId}/domain/remove", { params: { path: { storeId } }, body: { reason } }));
}

export type PageNumbers = components["schemas"]["PageNumbersDto"];

/** Custom pages across every store, and the Web designer's runs. */
export async function getPageNumbers(signal?: AbortSignal): Promise<PageNumbers> {
  return unwrap(await api.GET("/v1/admin/store-pages/numbers", { signal }));
}

export type InboxNumbers = components["schemas"]["InboxNumbersDto"];

/** Shoppers' messages and chats across every store: counts only. */
export async function getInboxNumbers(signal?: AbortSignal): Promise<InboxNumbers> {
  return unwrap(await api.GET("/v1/admin/store-messages/numbers", { signal }));
}

export type DraftNumbers = components["schemas"]["DraftNumbersDto"];

/** The Store manager's runs across every store (commerce/store-manager.md). */
export async function getDraftNumbers(signal?: AbortSignal): Promise<DraftNumbers> {
  return unwrap(await api.GET("/v1/admin/catalog/drafts/numbers", { signal }));
}

export type StaffShopper = components["schemas"]["StaffShopperDto"];

/** A shopper's account in a store, by email (shopper-accounts.md). A 404 when there is none. */
export async function findShopper(storeId: string, email: string): Promise<StaffShopper> {
  return unwrap(await api.GET("/v1/admin/stores/{storeId}/shoppers", { params: { path: { storeId }, query: { email } } }));
}

/** Everything the store keeps about the shopper, to hand them. Audited. */
export async function exportShopper(storeId: string, shopperId: string): Promise<unknown> {
  return unwrap(await api.GET("/v1/admin/stores/{storeId}/shoppers/{shopperId}/export", { params: { path: { storeId, shopperId } } }));
}

/** Deletes the account; its orders stay. Audited. */
export async function deleteShopper(storeId: string, shopperId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/stores/{storeId}/shoppers/{shopperId}", { params: { path: { storeId, shopperId } } }));
}

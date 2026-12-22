import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type Package = Schemas["PackageDto"];
export type PackageStatus = Package["status"];
export type PackagePrice = Schemas["PriceDto"];
export type PriceInput = Schemas["PriceInputDto"];
export type Limits = Schemas["LimitsDto"];
export type Limit = Schemas["LimitDto"];
export type Rollover = Schemas["RolloverDto"];
export type VatNote = Schemas["VatNoteDto"];
export type UpdatePackageBody = Schemas["UpdatePackageDto"];
export type PackageCard = Schemas["PackageCardDto"];
export type PricingText = Schemas["PricingTextDto"];

/** API calls of the packages module. Hooks and queries call these, never `api` directly. */

export async function listPackages(signal?: AbortSignal): Promise<Package[]> {
  return unwrap(await api.GET("/v1/admin/packages", { signal }));
}

export async function getPackage(packageId: string, signal?: AbortSignal): Promise<Package> {
  return unwrap(await api.GET("/v1/admin/packages/{packageId}", { params: { path: { packageId } }, signal }));
}

export async function createPackage(body: Schemas["CreatePackageDto"]): Promise<Package> {
  return unwrap(await api.POST("/v1/admin/packages", { body }));
}

export async function updatePackage(packageId: string, body: UpdatePackageBody): Promise<Package> {
  return unwrap(await api.PATCH("/v1/admin/packages/{packageId}", { params: { path: { packageId } }, body }));
}

export async function setPackageCard(packageId: string, body: Schemas["SetCardDto"]): Promise<Package> {
  return unwrap(await api.PUT("/v1/admin/packages/{packageId}/card", { params: { path: { packageId } }, body }));
}

export async function setPackagePrices(packageId: string, body: Schemas["SetPricesDto"]): Promise<Package> {
  return unwrap(await api.PUT("/v1/admin/packages/{packageId}/prices", { params: { path: { packageId } }, body }));
}

export async function publishPackage(packageId: string): Promise<Package> {
  return unwrap(await api.POST("/v1/admin/packages/{packageId}/publish", { params: { path: { packageId } } }));
}

export async function archivePackage(packageId: string, replacementId: string | null): Promise<Package> {
  return unwrap(await api.POST("/v1/admin/packages/{packageId}/archive", { params: { path: { packageId } }, body: { replacementId } }));
}

export async function restorePackage(packageId: string): Promise<Package> {
  return unwrap(await api.POST("/v1/admin/packages/{packageId}/restore", { params: { path: { packageId } } }));
}

export async function deletePackage(packageId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/packages/{packageId}", { params: { path: { packageId } } }));
}

export async function reorderPackages(packageIds: string[]): Promise<Package[]> {
  return unwrap(await api.PUT("/v1/admin/packages/order", { body: { packageIds } }));
}

export async function getVatNote(signal?: AbortSignal): Promise<VatNote> {
  return unwrap(await api.GET("/v1/admin/vat-note", { signal }));
}

export async function updateVatNote(body: VatNote): Promise<VatNote> {
  return unwrap(await api.PUT("/v1/admin/vat-note", { body }));
}

export async function getPricingText(signal?: AbortSignal): Promise<PricingText> {
  return unwrap(await api.GET("/v1/admin/pricing-text", { signal }));
}

export async function updatePricingText(text: Record<string, unknown>): Promise<PricingText> {
  return unwrap(await api.PUT("/v1/admin/pricing-text", { body: { text } }));
}

export type FreeAccountState = Schemas["FreeAccountStateDto"];
export type FreeAccountSetting = Schemas["FreeAccountSettingDto"];
export type SetFreeAccountBody = Schemas["SetFreeAccountSettingDto"];

export type AddOnPricesState = Schemas["AddOnPricesStateDto"];
export type AddOnPriceSetting = Schemas["AddOnPriceSettingDto"];
export type SetAddOnPricesBody = Schemas["SetAddOnPricesDto"];

/** Add-on prices (null until first saved) and the numbers to watch. */
export async function getAddOnPrices(signal?: AbortSignal): Promise<AddOnPricesState> {
  return unwrap(await api.GET("/v1/admin/add-on-prices", { signal }));
}

export async function updateAddOnPrices(body: SetAddOnPricesBody): Promise<AddOnPricesState> {
  return unwrap(await api.PUT("/v1/admin/add-on-prices", { body }));
}

/** The free account's setting (null until first saved), the base storage and the numbers to watch. */
export async function getFreeAccount(signal?: AbortSignal): Promise<FreeAccountState> {
  return unwrap(await api.GET("/v1/admin/free-account", { signal }));
}

/** The free AI credits, with the revision read: a stale one is `conflict`. */
export async function updateFreeAccount(body: SetFreeAccountBody): Promise<FreeAccountState> {
  return unwrap(await api.PUT("/v1/admin/free-account", { body }));
}

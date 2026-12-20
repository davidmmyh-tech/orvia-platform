import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** A store's discounts (commerce/discounts.md): the API calls. */
type Schemas = components["schemas"];
export type Discount = Schemas["DiscountDto"];
export type Discounts = Schemas["DiscountsDto"];
export type DiscountInput = Schemas["DiscountInputDto"];
export type DiscountState = Schemas["DiscountState"];
export type OrderDiscount = Schemas["OrderDiscountDto"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const one = (workspaceId: string, discountId: string) => ({ params: { path: { workspaceId, discountId } } });

export async function listDiscounts(workspaceId: string, signal?: AbortSignal): Promise<Discounts> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/discounts", { ...at(workspaceId), signal }));
}

export async function createDiscount(workspaceId: string, body: DiscountInput): Promise<Discount> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/discounts", { ...at(workspaceId), body }));
}

export async function updateDiscount(workspaceId: string, discountId: string, body: DiscountInput): Promise<Discount> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/discounts/{discountId}", { ...one(workspaceId, discountId), body }));
}

export async function endDiscount(workspaceId: string, discountId: string): Promise<Discount> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/discounts/{discountId}/end", one(workspaceId, discountId)));
}

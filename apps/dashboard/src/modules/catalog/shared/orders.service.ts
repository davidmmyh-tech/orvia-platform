import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** A store's orders, its shoppers, its sales and its revenue (commerce/orders.md, sales.md, revenue.md): the API calls. */
type Schemas = components["schemas"];
export type OrderStatus = Schemas["OrderStatus"];
export type PaymentStatus = Schemas["MerchantOrderDto"]["paymentStatus"];
export type OrderRow = Schemas["OrderRowDto"];
export type OrderCounts = Schemas["OrderCountsDto"];
export type OrdersPage = Schemas["OrdersPageDto"];
export type MerchantOrder = Schemas["MerchantOrderDto"];
export type OrderLine = Schemas["OrderLineDto"];
export type OrderEvent = Schemas["OrderEventDto"];
export type MoveBody = Schemas["MoveOrderDto"];
export type EditBody = Schemas["EditOrderDto"];
export type TypeBody = Schemas["TypeOrderDto"];
export type ShoppersPage = Schemas["ShoppersPageDto"];
export type Sales = Schemas["SalesDto"];
export type SalesPeriod = Schemas["SalesPeriod"];
export type VisitPage = Schemas["VisitPage"];
export type Revenue = Schemas["RevenueDto"];
export type RevenueCampaign = Schemas["RevenueCampaignDto"];
export type RevenueLine = Schemas["RevenueLineDto"];
export type RevenueNumbers = Schemas["RevenueNumbersDto"];
export type PostChannel = Schemas["PostChannel"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const atOrder = (workspaceId: string, orderId: string) => ({ params: { path: { workspaceId, orderId } } });

export async function listOrders(workspaceId: string, filter: { status?: OrderStatus; q?: string }, cursor: string | undefined, signal?: AbortSignal): Promise<OrdersPage> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/orders", { params: { path: { workspaceId }, query: { status: filter.status, q: filter.q || undefined, cursor } }, signal }));
}

export async function getOrderCounts(workspaceId: string, signal?: AbortSignal): Promise<OrderCounts> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/orders/counts", { ...at(workspaceId), signal }));
}

export async function getOrder(workspaceId: string, orderId: string, signal?: AbortSignal): Promise<MerchantOrder> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/orders/{orderId}", { ...atOrder(workspaceId, orderId), signal }));
}

export async function moveOrder(workspaceId: string, orderId: string, body: MoveBody): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/orders/{orderId}/move", { ...atOrder(workspaceId, orderId), body }));
}

export async function setOrderPayment(workspaceId: string, orderId: string, to: PaymentStatus): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/orders/{orderId}/payment", { ...atOrder(workspaceId, orderId), body: { to } }));
}

export async function setOrderCourier(workspaceId: string, orderId: string, body: { courier: string; trackingNumber: string }): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/orders/{orderId}/courier", { ...atOrder(workspaceId, orderId), body }));
}

export async function setOrderNote(workspaceId: string, orderId: string, note: string): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/orders/{orderId}/note", { ...atOrder(workspaceId, orderId), body: { note } }));
}

export async function editOrder(workspaceId: string, orderId: string, body: EditBody): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/orders/{orderId}", { ...atOrder(workspaceId, orderId), body }));
}

export async function typeOrder(workspaceId: string, body: TypeBody): Promise<{ id: string; reference: string }> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/orders", { ...at(workspaceId), body }));
}

export async function listShoppers(workspaceId: string, q: string, cursor: string | undefined, signal?: AbortSignal): Promise<ShoppersPage> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/shoppers", { params: { path: { workspaceId }, query: { q: q || undefined, cursor } }, signal }));
}

export async function getSales(workspaceId: string, query: { period: SalesPeriod; first?: string; last?: string }, signal?: AbortSignal): Promise<Sales> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/sales", { params: { path: { workspaceId }, query }, signal }));
}

export async function getRevenue(workspaceId: string, query: { period: SalesPeriod; first?: string; last?: string }, signal?: AbortSignal): Promise<Revenue> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/revenue", { params: { path: { workspaceId }, query }, signal }));
}

/** Null takes the cost away. */
export async function setCampaignCost(workspaceId: string, campaignId: string, cost: number | null): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/revenue/campaigns/{campaignId}/cost", { params: { path: { workspaceId, campaignId } }, body: { cost } }));
}

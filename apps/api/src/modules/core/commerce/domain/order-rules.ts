import type { OrderPaymentStatus, OrderStatus } from "@/generated/prisma/enums";

/**
 * How an order moves (docs/features/commerce/orders.md). Pure: no database, no clock. Each arrow
 * of the diagram is one entry here; a move that is not one is refused with `order_move_not_allowed`.
 */
export const ORDER_STATUSES = ["received", "approved", "shipped", "delivered", "cancelled", "declined", "refused_at_delivery", "returned"] as const satisfies readonly OrderStatus[];
export const PAYMENT_STATUSES = ["unpaid", "paid", "refunded"] as const satisfies readonly OrderPaymentStatus[];

/** How an order ended badly: never a sale, whatever was paid. */
export const ENDED_BADLY = ["cancelled", "declined", "refused_at_delivery", "returned"] as const satisfies readonly OrderStatus[];
export const endedBadly = (status: OrderStatus): boolean => (ENDED_BADLY as readonly OrderStatus[]).includes(status);

/** What a move does besides changing the status. */
export interface MoveEffect {
  /** `reserve`: take the lines from stock (refused when there are not enough); `release`: give them back; `choose`: the merchant says whether they go back. */
  stock: "reserve" | "release" | "choose" | null;
  /** The timestamp the move sets. */
  stamp: "approvedAt" | "shippedAt" | "deliveredAt" | "endedAt";
  /** A cash order is paid when it is delivered or picked up. */
  paysCash: boolean;
  /** Which email the shopper gets. */
  email: OrderEmail;
}

export type OrderEmail = "approved" | "shipped" | "delivered" | "ended";

const MOVES: Partial<Record<OrderStatus, Partial<Record<OrderStatus, MoveEffect>>>> = {
  received: {
    approved: { stock: "reserve", stamp: "approvedAt", paysCash: false, email: "approved" },
    cancelled: { stock: null, stamp: "endedAt", paysCash: false, email: "ended" },
    declined: { stock: null, stamp: "endedAt", paysCash: false, email: "ended" },
  },
  approved: {
    shipped: { stock: null, stamp: "shippedAt", paysCash: false, email: "shipped" },
    cancelled: { stock: "release", stamp: "endedAt", paysCash: false, email: "ended" },
  },
  shipped: {
    delivered: { stock: null, stamp: "deliveredAt", paysCash: true, email: "delivered" },
    refused_at_delivery: { stock: "choose", stamp: "endedAt", paysCash: false, email: "ended" },
  },
  delivered: {
    returned: { stock: "choose", stamp: "endedAt", paysCash: false, email: "ended" },
  },
};

/** What moving `from` to `to` does, or null when the diagram has no such arrow. */
export const moveOf = (from: OrderStatus, to: OrderStatus): MoveEffect | null => MOVES[from]?.[to] ?? null;

/** Where an order can go from its status, in the diagram's order. */
export const nextOf = (status: OrderStatus): OrderStatus[] => ORDER_STATUSES.filter((to) => moveOf(status, to) !== null);

/** The payment changes the merchant may make by hand. Paid can be undone; refunded only from paid. */
const PAYMENT_MOVES: Record<OrderPaymentStatus, readonly OrderPaymentStatus[]> = { unpaid: ["paid"], paid: ["unpaid", "refunded"], refunded: ["paid"] };
export const canPay = (from: OrderPaymentStatus, to: OrderPaymentStatus): boolean => PAYMENT_MOVES[from].includes(to);

/** Until it ships, the merchant can change its lines and address. */
export const editable = (status: OrderStatus): boolean => status === "received" || status === "approved";

/** Whether the stock is held by the order now: from approval until it is delivered, or ends. */
export const holdsStock = (status: OrderStatus): boolean => status === "approved" || status === "shipped";

/** What a way costs for an order's subtotal: free over its amount. */
export const shippingFor = (way: { price: number; freeOver: number | null }, subtotal: number): number => (way.freeOver !== null && subtotal >= way.freeOver ? 0 : way.price);

/**
 * What an edit does to stock, per variant: positive takes more, negative gives back. Only an
 * order that holds stock moves it; one still `received` holds nothing.
 */
export function stockDeltas(before: readonly { variantId: string; quantity: number }[], after: readonly { variantId: string; quantity: number }[]): Map<string, number> {
  const deltas = new Map<string, number>();
  for (const line of after) deltas.set(line.variantId, (deltas.get(line.variantId) ?? 0) + line.quantity);
  for (const line of before) deltas.set(line.variantId, (deltas.get(line.variantId) ?? 0) - line.quantity);
  for (const [id, delta] of deltas) if (delta === 0) deltas.delete(id);
  return deltas;
}


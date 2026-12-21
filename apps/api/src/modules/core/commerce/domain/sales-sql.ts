/**
 * The pieces of SQL a store's numbers are counted with, on orders named `o`: shared by the sales
 * page (sales.md) and the revenue report (revenue.md), so both count the same orders the same way.
 */
import { Prisma } from "@/generated/prisma/client";
import { NOT_SOLD } from "./order-rules";
import type { Span } from "./sales-rules";

/** An order that did not end badly: a sale. */
export const isSold = Prisma.sql`o.status::text <> ALL(${[...NOT_SOLD] as string[]}::text[])`;

type Moment = "placed_at" | "approved_at" | "shipped_at" | "delivered_at" | "paid_at";
export const inSpan = (column: Moment, span: Span) => Prisma.sql`(o.${Prisma.raw(column)} >= ${span.from} AND o.${Prisma.raw(column)} < ${span.to})`;
export const placedIn = (storeId: string, span: Span) => Prisma.sql`o.store_id = ${storeId}::uuid AND ${inSpan("placed_at", span)}`;

/** Every order a period's money can come from: placed, delivered or paid in it. */
export const inAnySpan = (storeId: string, span: Span) => Prisma.sql`o.store_id = ${storeId}::uuid AND (${inSpan("placed_at", span)} OR ${inSpan("delivered_at", span)} OR ${inSpan("paid_at", span)})`;

/** Of those: the orders placed, and the money received, delivered and paid. An edited order counts as it is now. */
export const moneyIn = (span: Span) => Prisma.sql`
  count(*) FILTER (WHERE ${inSpan("placed_at", span)})::int AS orders,
  count(*) FILTER (WHERE ${inSpan("placed_at", span)} AND ${isSold})::int AS sold,
  count(*) FILTER (WHERE ${inSpan("placed_at", span)} AND o.status = 'refused_at_delivery')::int AS refused,
  count(*) FILTER (WHERE ${inSpan("placed_at", span)} AND o.status IN ('delivered', 'returned'))::int AS handed_over,
  coalesce(sum(o.total) FILTER (WHERE ${inSpan("placed_at", span)} AND ${isSold}), 0)::bigint AS received,
  coalesce(sum(o.total) FILTER (WHERE ${inSpan("delivered_at", span)} AND o.status = 'delivered'), 0)::bigint AS delivered,
  coalesce(sum(o.total) FILTER (WHERE ${inSpan("paid_at", span)} AND o.payment_status = 'paid' AND ${isSold}), 0)::bigint AS paid`;

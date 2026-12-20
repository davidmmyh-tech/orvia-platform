import { Injectable } from "@nestjs/common";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Catalogs } from "./catalogs";
import { STORE_COUNTRY, STORE_CURRENCY, STORE_MINOR_UNITS, textOf } from "./catalog-rules";
import { refused } from "./errors";
import { NOT_SOLD, ORDER_STATUSES } from "./order-rules";
import type { CompareDto, MaybeCompareDto, SalesDto, SalesProductDto, SalesQueryDto } from "./sales.dto";
import { daysOf, periodOf, shareOf, type Span, storeTimeZone, VISIT_PAGES } from "./sales-rules";
import { StoreVisits } from "./store-visits";

const BAD = [...NOT_SOLD] as string[];
const TOP = 10;

type Row = Record<string, unknown>;
const int = (value: unknown): number => (value === null || value === undefined ? 0 : Number(value));
const maybe = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const compare = (now: number, before: number): CompareDto => ({ now, before });

/**
 * A store's sales page (docs/features/commerce/sales.md): every number worked out here, from the
 * orders and the visits, in the store's time zone and currency, for the period a person picks and
 * the one before it. An order that ended badly is never a sale. Counted on each read: indexes on the
 * orders' store and time keep it to the period's rows. A member gets every number but money.
 */
@Injectable()
export class Sales {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly visits: StoreVisits,
    private readonly clock: Clock,
  ) {}

  async read(workspaceId: string, query: SalesQueryDto, seesMoney: boolean): Promise<SalesDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const zone = storeTimeZone(STORE_COUNTRY);
    const period = periodOf(query.period, this.clock.now(), zone, { first: query.first, last: query.last });
    if (!period) throw refused([{ field: "last", rule: "invalid_range" }]);
    const { current, previous } = period;
    const id = store.id;
    const m = <T>(value: T): T | null => (seesMoney ? value : null);

    const [totals, totalsBefore, kept, keptBefore, byDay, byHour, bySource, ends, times, timesBefore, products, stock, shoppers, waiting, visits, visitsBefore] = await Promise.all([
      this.totals(id, current),
      this.totals(id, previous),
      this.kept(id, current),
      this.kept(id, previous),
      this.byDay(id, current, zone),
      this.prisma.$queryRaw<Row[]>`SELECT extract(dow FROM ${local(zone)})::int AS weekday, extract(hour FROM ${local(zone)})::int AS hour, count(*)::int AS orders FROM orders o WHERE ${placedIn(id, current)} GROUP BY 1, 2 ORDER BY 1, 2`,
      this.prisma.$queryRaw<Row[]>`SELECT o.channel::text AS source, count(*)::int AS orders, coalesce(sum(o.total) FILTER (WHERE ${good}), 0)::bigint AS sales FROM orders o WHERE ${placedIn(id, current)} GROUP BY 1 ORDER BY 2 DESC`,
      this.prisma.$queryRaw<Row[]>`SELECT o.status::text AS status, count(*)::int AS orders, coalesce(sum(o.total), 0)::bigint AS total FROM orders o WHERE ${placedIn(id, current)} GROUP BY 1`,
      this.times(id, current),
      this.times(id, previous),
      this.products(id, current),
      this.stock(id, store.lowStock),
      this.shoppers(id, current),
      this.prisma.$queryRaw<Row[]>`SELECT o.status::text AS status, count(*)::int AS count, min(CASE o.status WHEN 'received' THEN o.placed_at WHEN 'approved' THEN o.approved_at ELSE o.shipped_at END) AS since FROM orders o WHERE o.store_id = ${id}::uuid AND o.status IN ('received', 'approved', 'shipped') GROUP BY 1`,
      this.visits.read(id, current, zone),
      this.visits.read(id, previous, zone),
    ]);

    const orders = int(totals.orders);
    const ordersBefore = int(totalsBefore.orders);
    const average = (row: Row): number | null => (int(row.good) > 0 ? Math.round(int(row.received) / int(row.good)) : null);
    const byDayMap = new Map(byDay.map((row) => [String(row.day), row]));
    const waitingOf = (status: string) => {
      const row = waiting.find((item) => item.status === status);
      return { count: int(row?.count), oldestSince: row?.since ? (row.since as Date).toISOString() : null };
    };
    // The best sellers by pieces, and how many days their stock lasts at the period's pace.
    const days = daysOf(current).length;
    const stockOf = await this.variantStock(products.byPieces.map((item) => item.variantId!).slice(0, 5));

    return {
      period: { first: current.first, last: current.last, previousFirst: previous.first, previousLast: previous.last, timeZone: zone },
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
      money: seesMoney
        ? {
            received: compare(int(totals.received), int(totalsBefore.received)),
            delivered: compare(int(totals.delivered), int(totalsBefore.delivered)),
            paid: compare(int(totals.paid), int(totalsBefore.paid)),
            averageOrder: { now: average(totals), before: average(totalsBefore) },
            shipping: compare(int(totals.shipping), int(totalsBefore.shipping)),
            kept: compare(int(kept.kept), int(keptBefore.kept)),
            linesWithoutCost: int(kept.without),
          }
        : null,
      orders: {
        count: compare(orders, ordersBefore),
        byDay: daysOf(current).map((day) => ({ day, orders: int(byDayMap.get(day)?.orders), sales: m(int(byDayMap.get(day)?.sales)), visits: visits.byDay.get(day) ?? 0 })),
        byHour: byHour.map((row) => ({ weekday: int(row.weekday), hour: int(row.hour), orders: int(row.orders) })),
        bySource: bySource.map((row) => ({ source: row.source as "website" | "chat" | "typed", orders: int(row.orders), sales: m(int(row.sales)) })),
        cash: orders,
      },
      ends: ORDER_STATUSES.filter((status) => status !== "awaiting_payment").map((status) => {
        const row = ends.find((item) => item.status === status);
        return { status, orders: int(row?.orders), share: shareOf(int(row?.orders), orders), total: m(int(row?.total)) };
      }),
      times: { approve: pair(times.approve, timesBefore.approve), ship: pair(times.ship, timesBefore.ship), deliver: pair(times.deliver, timesBefore.deliver) },
      products: {
        ...products,
        byMoney: products.byMoney.map((item) => ({ ...item, sales: m(item.sales) })),
        byPieces: products.byPieces.map((item) => ({ ...item, sales: m(item.sales) })),
        byCategory: products.byCategory.map((item) => ({ ...item, sales: m(item.sales) })),
      },
      stock: {
        ...stock,
        value: m(stock.value),
        lasting: products.byPieces.slice(0, 5).map((item) => {
          const left = stockOf.get(item.variantId!) ?? 0;
          const perDay = item.pieces / days;
          return { ...item, sales: m(item.sales), stock: left, days: perDay > 0 ? Math.floor(left / perDay) : null };
        }),
      },
      shoppers: { ...shoppers, best: m(shoppers.best) },
      waiting: { received: waitingOf("received"), approved: waitingOf("approved"), shipped: waitingOf("shipped") },
      visits: {
        visits: compare(visits.visits, visitsBefore.visits),
        views: compare(visits.views, visitsBefore.views),
        ordered: { now: shareOf(orders, visits.visits), before: shareOf(ordersBefore, visitsBefore.visits) },
        landings: VISIT_PAGES.map((page) => ({ page, visits: visits.landings[page] ?? 0 }))
          .filter((item) => item.visits > 0)
          .sort((a, b) => b.visits - a.visits),
      },
    };
  }

  private async totals(storeId: string, span: Span): Promise<Row> {
    const [row] = await this.prisma.$queryRaw<Row[]>`
      SELECT
        count(*) FILTER (WHERE ${inSpan("placed_at", span)})::int AS orders,
        count(*) FILTER (WHERE ${inSpan("placed_at", span)} AND ${good})::int AS good,
        coalesce(sum(o.total) FILTER (WHERE ${inSpan("placed_at", span)} AND ${good}), 0)::bigint AS received,
        coalesce(sum(o.shipping) FILTER (WHERE ${inSpan("placed_at", span)} AND ${good}), 0)::bigint AS shipping,
        coalesce(sum(o.total) FILTER (WHERE ${inSpan("delivered_at", span)} AND o.status = 'delivered'), 0)::bigint AS delivered,
        coalesce(sum(o.total) FILTER (WHERE ${inSpan("paid_at", span)} AND o.payment_status = 'paid' AND ${good}), 0)::bigint AS paid
      FROM orders o
      WHERE o.store_id = ${storeId}::uuid AND (${inSpan("placed_at", span)} OR ${inSpan("delivered_at", span)} OR ${inSpan("paid_at", span)})`;
    return row ?? {};
  }

  /** The lines' totals less their cost, less what discounts took off the orders (commerce/discounts.md). */
  private async kept(storeId: string, span: Span): Promise<Row> {
    const [[row], [discounts]] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
      SELECT coalesce(sum(l.line_total - l.unit_cost * l.quantity) FILTER (WHERE l.unit_cost IS NOT NULL), 0)::bigint AS kept, count(*) FILTER (WHERE l.unit_cost IS NULL)::int AS without
      FROM order_lines l JOIN orders o ON o.id = l.order_id
      WHERE ${placedIn(storeId, span)} AND ${good}`,
      this.prisma.$queryRaw<Row[]>`SELECT coalesce(sum(o.discount), 0)::bigint AS given FROM orders o WHERE ${placedIn(storeId, span)} AND ${good}`,
    ]);
    return { ...row, kept: int(row?.kept) - int(discounts?.given) };
  }

  private byDay(storeId: string, span: Span, zone: string): Promise<Row[]> {
    return this.prisma.$queryRaw<Row[]>`
      SELECT to_char(${local(zone)}, 'YYYY-MM-DD') AS day, count(*)::int AS orders, coalesce(sum(o.total) FILTER (WHERE ${good}), 0)::bigint AS sales
      FROM orders o WHERE ${placedIn(storeId, span)} GROUP BY 1`;
  }

  private async times(storeId: string, span: Span): Promise<{ approve: number | null; ship: number | null; deliver: number | null }> {
    const [row] = await this.prisma.$queryRaw<Row[]>`
      SELECT
        avg(extract(epoch FROM o.approved_at - o.placed_at)) FILTER (WHERE ${inSpan("approved_at", span)}) / 3600 AS approve,
        avg(extract(epoch FROM o.shipped_at - o.approved_at)) FILTER (WHERE ${inSpan("shipped_at", span)} AND o.approved_at IS NOT NULL) / 3600 AS ship,
        avg(extract(epoch FROM o.delivered_at - o.shipped_at)) FILTER (WHERE ${inSpan("delivered_at", span)} AND o.shipped_at IS NOT NULL) / 3600 AS deliver
      FROM orders o
      WHERE o.store_id = ${storeId}::uuid AND (${inSpan("approved_at", span)} OR ${inSpan("shipped_at", span)} OR ${inSpan("delivered_at", span)})`;
    const hours = (value: unknown) => (maybe(value) === null ? null : Math.round(Number(value) * 10) / 10);
    return { approve: hours(row?.approve), ship: hours(row?.ship), deliver: hours(row?.deliver) };
  }

  private async products(storeId: string, span: Span): Promise<{ byMoney: SalesProductDto[]; byPieces: SalesProductDto[]; byCategory: { id: string; name: { en: string; ar: string }; pieces: number; sales: number }[]; soldNothing: number; soldNothingSome: SalesProductDto[]; endedBadly: SalesProductDto[] }> {
    const variants = (order: Prisma.Sql) => this.prisma.$queryRaw<Row[]>`
      SELECT l.product_id, l.variant_id, (array_agg(l.title ORDER BY o.placed_at DESC))[1] AS title, (array_agg(l.options ORDER BY o.placed_at DESC))[1] AS options,
        sum(l.quantity)::int AS pieces, sum(l.line_total)::bigint AS sales, count(DISTINCT o.id)::int AS orders
      FROM order_lines l JOIN orders o ON o.id = l.order_id
      WHERE ${placedIn(storeId, span)} AND ${good}
      GROUP BY l.product_id, l.variant_id ORDER BY ${order} LIMIT ${TOP}`;
    const [byMoney, byPieces, byCategory, nothing, nothingSome, endedBadly] = await Promise.all([
      variants(Prisma.sql`sales DESC, pieces DESC`),
      variants(Prisma.sql`pieces DESC, sales DESC`),
      this.prisma.$queryRaw<Row[]>`
        SELECT c.id, c.name, sum(l.quantity)::int AS pieces, sum(l.line_total)::bigint AS sales
        FROM order_lines l JOIN orders o ON o.id = l.order_id JOIN product_categories pc ON pc.product_id = l.product_id JOIN categories c ON c.id = pc.category_id
        WHERE ${placedIn(storeId, span)} AND ${good}
        GROUP BY c.id, c.name ORDER BY sales DESC`,
      this.prisma.$queryRaw<Row[]>`SELECT count(*)::int AS count FROM products p WHERE ${unsold(storeId, span)}`,
      this.prisma.$queryRaw<Row[]>`SELECT p.id AS product_id, p.title FROM products p WHERE ${unsold(storeId, span)} ORDER BY p.created_at DESC LIMIT ${TOP}`,
      this.prisma.$queryRaw<Row[]>`
        SELECT l.product_id, (array_agg(l.title ORDER BY o.placed_at DESC))[1] AS title, sum(l.quantity)::int AS pieces, count(DISTINCT o.id)::int AS orders
        FROM order_lines l JOIN orders o ON o.id = l.order_id
        WHERE ${placedIn(storeId, span)} AND NOT ${good}
        GROUP BY l.product_id ORDER BY orders DESC LIMIT 5`,
    ]);
    const product = (row: Row): SalesProductDto => ({
      productId: String(row.product_id),
      variantId: row.variant_id ? String(row.variant_id) : null,
      title: textOf(row.title),
      options: (row.options as SalesProductDto["options"] | undefined) ?? [],
      pieces: int(row.pieces),
      sales: int(row.sales),
      orders: int(row.orders),
    });
    return {
      byMoney: byMoney.map(product),
      byPieces: byPieces.map(product),
      byCategory: byCategory.map((row) => ({ id: String(row.id), name: textOf(row.name), pieces: int(row.pieces), sales: int(row.sales) })),
      soldNothing: int(nothing[0]?.count),
      soldNothingSome: nothingSome.map(product),
      endedBadly: endedBadly.map(product),
    };
  }

  private async stock(storeId: string, lowStock: number | null): Promise<{ outOfStock: number; low: number; pieces: number; value: number }> {
    const [row] = await this.prisma.$queryRaw<Row[]>`
      SELECT count(*) FILTER (WHERE v.stock = 0)::int AS out, count(*) FILTER (WHERE v.stock > 0 AND v.stock <= ${lowStock ?? -1})::int AS low,
        coalesce(sum(v.stock), 0)::bigint AS pieces, coalesce(sum(v.stock::bigint * coalesce(v.sale_price, v.price)), 0)::bigint AS value
      FROM product_variants v JOIN products p ON p.id = v.product_id
      WHERE v.store_id = ${storeId}::uuid AND v.archived_at IS NULL AND p.archived_at IS NULL AND p.published_at IS NOT NULL AND v.stock IS NOT NULL`;
    return { outOfStock: int(row?.out), low: int(row?.low), pieces: int(row?.pieces), value: int(row?.value) };
  }

  private async variantStock(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.productVariant.findMany({ where: { id: { in: ids } }, select: { id: true, stock: true } });
    return new Map(rows.map((row) => [row.id, row.stock ?? 0]));
  }

  private async shoppers(storeId: string, span: Span) {
    const [counts, best, places] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
        WITH period AS (SELECT DISTINCT o.shopper_phone FROM orders o WHERE ${placedIn(storeId, span)} AND ${good}),
        history AS (
          SELECT o.shopper_phone, min(o.placed_at) AS first_at, count(*) FILTER (WHERE ${good}) AS orders
          FROM orders o WHERE o.store_id = ${storeId}::uuid AND o.shopper_phone IN (SELECT shopper_phone FROM period) GROUP BY o.shopper_phone)
        SELECT count(*) FILTER (WHERE first_at >= ${span.from})::int AS new, count(*) FILTER (WHERE first_at < ${span.from})::int AS returning,
          count(*) FILTER (WHERE orders >= 2)::int AS again, count(*)::int AS all
        FROM history`,
      this.prisma.$queryRaw<Row[]>`
        SELECT (array_agg(o.shopper_name ORDER BY o.placed_at DESC))[1] AS name, count(*)::int AS orders, sum(o.total)::bigint AS total
        FROM orders o WHERE ${placedIn(storeId, span)} AND ${good}
        GROUP BY o.shopper_phone ORDER BY total DESC LIMIT 5`,
      this.prisma.$queryRaw<Row[]>`
        SELECT coalesce(o.address->'governorate'->>'key', o.address->>'city') AS key,
          (array_agg(coalesce(o.address->'governorate'->'name', jsonb_build_object('en', o.address->>'city', 'ar', o.address->>'city'))))[1] AS name,
          count(*)::int AS orders
        FROM orders o WHERE ${placedIn(storeId, span)} AND o.address IS NOT NULL
        GROUP BY 1 HAVING coalesce(o.address->'governorate'->>'key', o.address->>'city') IS NOT NULL ORDER BY 3 DESC LIMIT ${TOP}`,
    ]);
    const row = counts[0] ?? {};
    return {
      new: int(row.new),
      returning: int(row.returning),
      orderedAgain: shareOf(int(row.again), int(row.all)),
      best: best.map((item) => ({ name: String(item.name), orders: int(item.orders), total: int(item.total) })),
      byPlace: places.map((item) => ({ key: String(item.key), name: textOf(item.name), orders: int(item.orders) })),
    };
  }
}

/** An order that did not end badly: a sale. */
const good = Prisma.sql`o.status::text <> ALL(${BAD}::text[])`;
/** The order's time of placing, on the store's clock. */
const local = (zone: string) => Prisma.sql`(o.placed_at AT TIME ZONE 'UTC' AT TIME ZONE ${zone})`;
const inSpan = (column: "placed_at" | "approved_at" | "shipped_at" | "delivered_at" | "paid_at", span: Span) => Prisma.sql`(o.${Prisma.raw(column)} >= ${span.from} AND o.${Prisma.raw(column)} < ${span.to})`;
const placedIn = (storeId: string, span: Span) => Prisma.sql`o.store_id = ${storeId}::uuid AND ${inSpan("placed_at", span)}`;
/** A product on the store that no sale of the period has. */
const unsold = (storeId: string, span: Span) => Prisma.sql`p.store_id = ${storeId}::uuid AND p.published_at IS NOT NULL AND p.archived_at IS NULL AND NOT EXISTS (
  SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE l.product_id = p.id AND ${placedIn(storeId, span)} AND ${good})`;
const pair = (now: number | null, before: number | null): MaybeCompareDto => ({ now, before });

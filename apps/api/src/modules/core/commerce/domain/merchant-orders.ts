import { HttpStatus, Injectable } from "@nestjs/common";
import type { PlacedAddress } from "@orvistra/templates";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { type Order, Prisma, type TrackedLink } from "@/generated/prisma/client";
import { PrismaService } from "@/infra/database/prisma.service";
import { decodeCursor, encodeCursor } from "@/modules/core/sites/sites.module";
import { Catalogs } from "./catalogs";
import { minorUnits, STORE_CURRENCY, STORE_MINOR_UNITS, textOf } from "./catalog-rules";
import type { CartWayDto } from "./checkout.dto";
import { orderDiscountOf } from "./discount-rules";
import { canPay, editable, NOT_SOLD, nextOf, PAYMENT_STATUSES } from "./order-rules";
import type { ListOrdersDto, ListShoppersDto, MerchantOrderDto, OrderCountsDto, OrderRowDto, OrdersPageDto, ShoppersPageDto } from "./orders.dto";
import type { OrderSourceDto } from "./tracked-links.dto";

const PAGE = 30;
export const orderNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Order not found");

const ROW = {
  id: true, reference: true, status: true, paymentStatus: true, paymentMethod: true, channel: true, placedAt: true, shopperName: true, shopperPhone: true, total: true, currency: true, shippingWay: true,
  lines: { select: { quantity: true } },
} as const satisfies Prisma.OrderSelect;
type Row = Prisma.OrderGetPayload<{ select: typeof ROW }>;

const toRow = (row: Row): OrderRowDto => ({
  id: row.id,
  reference: row.reference,
  status: row.status,
  paymentStatus: row.paymentStatus,
  paymentMethod: row.paymentMethod,
  channel: row.channel,
  placedAt: row.placedAt.toISOString(),
  shopperName: row.shopperName,
  shopperPhone: row.shopperPhone,
  pieces: row.lines.reduce((sum, line) => sum + line.quantity, 0),
  total: row.total,
  currency: row.currency,
  minorUnits: minorUnits(row.currency),
  wayKind: (row.shippingWay as { kind: "delivery" | "pickup" }).kind,
});

/** The shopper list's place: the latest order's time and the phone, since a shopper is known by their phone. */
const shopperCursor = (at: Date, phone: string): string => Buffer.from(`${at.toISOString()}|${phone}`).toString("base64url");
function readShopperCursor(cursor: string | undefined): { at: Date; phone: string } | null {
  if (!cursor) return null;
  const [time, phone] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const at = new Date(time ?? "");
  return phone && /^\+\d{6,16}$/.test(phone) && !Number.isNaN(at.getTime()) ? { at, phone } : null;
}

/** What a search typed in the list finds: a reference, a phone (any digits in it), or part of a name. */
function searchOf(q: string | undefined): Prisma.OrderWhereInput | null {
  const text = q?.trim();
  if (!text) return null;
  const digits = text.replace(/\D/g, "");
  return { OR: [{ reference: text.toUpperCase() }, ...(digits.length >= 4 ? [{ shopperPhone: { contains: digits } }] : []), { shopperName: { contains: text, mode: "insensitive" } }] };
}

/**
 * A store's orders as the dashboard reads them (docs/features/commerce/orders.md): the list, the
 * counts of what waits on the merchant, one order with what it can do next, and the shoppers the
 * orders name. A cost is shown only to the owner and admins.
 */
/** What the store kept of where the shopper came from, or what the merchant said when they typed the order in. */
const sourceOf = (order: SourceRow): OrderSourceDto | null => {
  if (order.typedChannel || order.typedCampaignTitle !== null) return { kind: "typed", channel: order.typedChannel, campaignId: order.typedCampaignId, campaignTitle: order.typedCampaign?.title ?? order.typedCampaignTitle, postId: null };
  const { link } = order;
  return order.sourceKind && { kind: order.sourceKind, channel: link?.channel ?? null, campaignId: link?.campaignId ?? null, campaignTitle: link?.campaign?.title ?? link?.campaignTitle ?? null, postId: link?.postId ?? null };
};
type LinkRow = Pick<TrackedLink, "channel" | "campaignId" | "campaignTitle" | "postId"> & { campaign: { title: string } | null };
type SourceRow = Pick<Order, "sourceKind" | "typedChannel" | "typedCampaignId" | "typedCampaignTitle"> & { typedCampaign: { title: string } | null; link: LinkRow | null };

@Injectable()
export class MerchantOrders {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
  ) {}

  async list(workspaceId: string, query: ListOrdersDto): Promise<OrdersPageDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const cursor = decodeCursor(query.cursor);
    // One still waiting for its online payment is nobody's to act on yet: it shows once paid (online-payment.md).
    const and: Prisma.OrderWhereInput[] = [{ storeId: store.id, status: { not: "awaiting_payment" } }];
    if (query.status) and.push({ status: query.status });
    const search = searchOf(query.q);
    if (search) and.push(search);
    if (cursor) and.push({ OR: [{ placedAt: { lt: cursor.at } }, { placedAt: cursor.at, id: { lt: cursor.id } }] });
    const [rows, counts] = await Promise.all([
      this.prisma.order.findMany({ where: { AND: and }, orderBy: [{ placedAt: "desc" }, { id: "desc" }], take: PAGE + 1, select: ROW }),
      this.counts(store.id),
    ]);
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return { items: page.map(toRow), nextCursor: rows.length > PAGE && last ? encodeCursor(last.placedAt, last.id) : null, counts };
  }

  /** What waits on the merchant: shown beside the orders in the dashboard's menu. */
  async counts(storeId: string): Promise<OrderCountsDto> {
    const [grouped, oldest] = await Promise.all([
      this.prisma.order.groupBy({ by: ["status"], where: { storeId, status: { in: ["received", "approved", "shipped"] } }, _count: { _all: true } }),
      this.prisma.order.findFirst({ where: { storeId, status: "received" }, orderBy: { placedAt: "asc" }, select: { placedAt: true } }),
    ]);
    const of = (status: string) => grouped.find((group) => group.status === status)?._count._all ?? 0;
    return { received: of("received"), approved: of("approved"), shipped: of("shipped"), oldestReceivedAt: oldest?.placedAt.toISOString() ?? null };
  }

  async countsOf(workspaceId: string): Promise<OrderCountsDto> {
    return this.counts((await this.catalogs.storeOf(workspaceId)).id);
  }

  async get(workspaceId: string, orderId: string, seesCost: boolean): Promise<MerchantOrderDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, storeId: store.id },
      select: {
        ...ROW,
        shopperEmail: true, note: true, merchantNote: true, language: true, address: true, subtotal: true, discount: true, discountCopy: true, shipping: true, courier: true, trackingNumber: true, restocked: true, sourceKind: true,
        typedChannel: true, typedCampaignId: true, typedCampaignTitle: true, typedCampaign: { select: { title: true } },
        link: { select: { channel: true, campaignId: true, campaignTitle: true, postId: true, campaign: { select: { title: true } } } },
        lines: { orderBy: { position: "asc" }, select: { id: true, productId: true, variantId: true, title: true, options: true, answers: true, sku: true, quantity: true, unitPrice: true, lineTotal: true, unitCost: true } },
        events: { orderBy: { at: "asc" }, select: { kind: true, from: true, to: true, at: true, by: { select: { name: true } } } },
      },
    });
    if (!order) throw orderNotFound();
    return {
      ...toRow(order),
      shopperEmail: order.shopperEmail,
      note: order.note,
      merchantNote: order.merchantNote,
      language: order.language === "ar" ? "ar" : "en",
      address: order.address as unknown as PlacedAddress | null,
      way: order.shippingWay as unknown as CartWayDto,
      lines: order.lines.map((line) => ({
        id: line.id,
        productId: line.productId,
        variantId: line.variantId,
        title: textOf(line.title),
        options: line.options as unknown as MerchantOrderDto["lines"][number]["options"],
        answers: line.answers as unknown as MerchantOrderDto["lines"][number]["answers"],
        sku: line.sku,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        unitCost: seesCost ? line.unitCost : null,
      })),
      subtotal: order.subtotal,
      discount: orderDiscountOf(order),
      shipping: order.shipping,
      courier: order.courier,
      trackingNumber: order.trackingNumber,
      restocked: order.restocked,
      next: nextOf(order.status),
      paymentNext: PAYMENT_STATUSES.filter((to) => canPay(order, to)),
      editable: editable(order),
      source: sourceOf(order),
      events: order.events.map((event) => ({ kind: event.kind, from: event.from, to: event.to, byName: event.by?.name ?? null, at: event.at.toISOString() })),
    };
  }

  /**
   * The store's shoppers, built from its orders: one per phone, with the name and email of their
   * latest order, how many orders that did not end badly, and what those came to. The latest first.
   */
  async shoppers(workspaceId: string, query: ListShoppersDto): Promise<ShoppersPageDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const cursor = readShopperCursor(query.cursor);
    const text = query.q?.trim() ?? "";
    const digits = text.replace(/\D/g, "");
    const search = text ? Prisma.sql`AND (o.shopper_name ILIKE ${`%${text}%`} ${digits.length >= 4 ? Prisma.sql`OR o.shopper_phone LIKE ${`%${digits}%`}` : Prisma.empty})` : Prisma.empty;
    const after = cursor ? Prisma.sql`WHERE (s.last_at, s.phone) < (${cursor.at}, ${cursor.phone})` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<{ phone: string; name: string; email: string; orders: number; total: number; first_at: Date; last_at: Date }[]>`
      SELECT * FROM (
        SELECT o.shopper_phone AS phone,
          (array_agg(o.shopper_name ORDER BY o.placed_at DESC))[1] AS name,
          (array_agg(o.shopper_email ORDER BY o.placed_at DESC))[1] AS email,
          count(*) FILTER (WHERE o.status::text <> ALL(${[...NOT_SOLD]}::text[]))::int AS orders,
          coalesce(sum(o.total) FILTER (WHERE o.status::text <> ALL(${[...NOT_SOLD]}::text[])), 0)::int AS total,
          min(o.placed_at) AS first_at, max(o.placed_at) AS last_at
        FROM orders o WHERE o.store_id = ${store.id}::uuid ${search}
        GROUP BY o.shopper_phone
      ) s ${after}
      ORDER BY s.last_at DESC, s.phone DESC
      LIMIT ${PAGE + 1}`;
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({ name: row.name, phone: row.phone, email: row.email, orders: row.orders, total: row.total, firstAt: row.first_at.toISOString(), lastAt: row.last_at.toISOString() })),
      nextCursor: rows.length > PAGE && last ? shopperCursor(last.last_at, last.phone) : null,
      currency: STORE_CURRENCY,
      minorUnits: STORE_MINOR_UNITS,
    };
  }
}

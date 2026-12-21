import { randomBytes } from "node:crypto";
import { HttpStatus, Injectable } from "@nestjs/common";
import { type PlacedAddress, readAddress, shopperSchema } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { type StoreScope, Stores } from "@/modules/core/sites/sites.module";
import { type CartKey, discountLines, LINE_SELECT, priceLine } from "./carts";
import { minorUnits, STORE_COUNTRY, STORE_CURRENCY, textOf } from "./catalog-rules";
import type { CartWayDto, CheckoutNumbersDto, OrderSummaryDto, PlacedOrderDto, PlaceOrderDto } from "./checkout.dto";
import { PLACING_KEY_HOURS, referenceOf, waysFor } from "./checkout-rules";
import { CommerceEvent } from "./commerce.events";
import { orderDiscountOf } from "./discount-rules";
import { alreadyUsed, Discounts, usedUp } from "./discounts";
import { refused } from "./errors";
import type { WayCopy } from "./order-edits";
import { GatewayAccounts } from "./gateway-accounts";
import { ONLINE_HOLD_MINUTES } from "./online-payment-rules";
import { OnlinePayments } from "./online-payments";
import { OrderEmails } from "./order-emails";
import { OrderLimits } from "./order-limits";
import { moveStock, piecesByVariant } from "./order-stock";
import { hashSecret, isSecret, newSecret } from "./secrets";
import { toWay } from "./shipping";
import { TrackedLinks } from "./tracked-links";

const HOUR_MS = 60 * 60 * 1000;
const notOpen = () => new AppException(ErrorCode.store_not_open, HttpStatus.CONFLICT, "The store takes no orders now");
const blocked = (reason: string) => new AppException(ErrorCode.checkout_blocked, HttpStatus.CONFLICT, "The cart cannot be ordered now", [{ field: "cart", rule: reason }]);
const orderNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Order not found");

const wayOf = (value: unknown): CartWayDto => value as CartWayDto;

/** The steps an order reached, for the shopper's page: each with when, and how it ended if it did. */
const stepsOf = (order: { status: string; paymentMethod: string; paidAt: Date | null; placedAt: Date; approvedAt: Date | null; shippedAt: Date | null; deliveredAt: Date | null; endedAt: Date | null }) => [
  // An order to be paid online reaches the store only once paid.
  ...(order.paymentMethod === "online" && !order.paidAt ? [] : [{ status: "received", at: order.paidAt && order.paymentMethod === "online" ? order.paidAt : order.placedAt }]),
  ...(order.approvedAt ? [{ status: "approved", at: order.approvedAt }] : []),
  ...(order.shippedAt ? [{ status: "shipped", at: order.shippedAt }] : []),
  ...(order.deliveredAt ? [{ status: "delivered", at: order.deliveredAt }] : []),
  ...(order.endedAt ? [{ status: order.status, at: order.endedAt }] : []),
].map((step) => ({ status: step.status, at: step.at.toISOString() }));

/**
 * Placing an order in a store (docs/features/commerce/checkout.md). The API prices the cart again
 * and refuses a total that is not the one the shopper saw; the order keeps its own copy of every
 * line, price, way and address; it reserves nothing and starts as `received`. The same key from
 * the shopper's page within a day answers the same order.
 */
@Injectable()
export class Orders {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stores: Stores,
    private readonly limits: OrderLimits,
    private readonly emails: OrderEmails,
    private readonly discounts: Discounts,
    private readonly gateways: GatewayAccounts,
    private readonly payments: OnlinePayments,
    private readonly links: TrackedLinks,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Orders.name);
  }

  async place(scope: StoreScope, cartToken: CartKey, input: PlaceOrderDto, touch?: string): Promise<PlacedOrderDto> {
    const repeat = await this.repeated(scope, input.key);
    if (repeat) return repeat;
    // A key from before its day is free again: the row the retention run has not removed yet is cleared first.
    await this.prisma.orderPlacing.deleteMany({ where: { storeId: scope.storeId, key: input.key, createdAt: { lte: new Date(this.clock.now().getTime() - PLACING_KEY_HOURS * HOUR_MS) } } });
    if (!(await this.stores.isPublic(scope))) throw notOpen();

    const store = await this.prisma.store.findUniqueOrThrow({ where: { id: scope.storeId }, select: { orderChatPhone: true } });
    const country = STORE_COUNTRY;
    const problems: { field: string; rule: string }[] = [];
    const shopper = shopperSchema(country).safeParse(input.shopper);
    if (!shopper.success) for (const issue of shopper.error.issues) problems.push({ field: `shopper.${String(issue.path[0])}`, rule: issue.path[0] === "phone" ? "invalid" : issue.code === "too_small" ? "required" : "invalid" });
    if (input.channel === "chat" && !store.orderChatPhone) problems.push({ field: "channel", rule: "not_offered" });
    // Paying online: only through the store's own working gateway, and not with an order sent on chat (online-payment.md).
    const online = input.payment === "online";
    const gateway = online ? await this.gateways.live(scope.storeId) : null;
    if (online && !gateway) problems.push({ field: "payment", rule: "not_offered" });
    if (online && input.channel === "chat") problems.push({ field: "payment", rule: "not_with_chat" });

    const way = await this.prisma.shippingWay.findFirst({ where: { id: input.way, storeId: scope.storeId }, select: { id: true, kind: true, name: true, price: true, freeOver: true, zones: true, deliveryTime: true, pickupAddress: true } });
    if (!way) throw new AppException(ErrorCode.shipping_way_unavailable, HttpStatus.CONFLICT, "The shipping way is not offered");
    let address: PlacedAddress | null = null;
    if (way.kind === "delivery") {
      const read = readAddress(country, input.address ?? {});
      if ("problems" in read) for (const problem of read.problems) problems.push({ field: `address.${problem.field}`, rule: problem.problem });
      else address = read.address;
    }
    if (problems.length > 0 || !shopper.success) throw refused(problems);
    const { phone, email } = shopper.data;
    if (await this.limits.reached(scope.storeId, phone, email)) {
      this.logger.warn({ event: CommerceEvent.orderLimited, storeId: scope.storeId }, "Orders from one phone or email reached the day's limit");
      throw new AppException(ErrorCode.rate_limited, HttpStatus.TOO_MANY_REQUESTS, "Too many orders from this phone or email today");
    }

    const now = this.clock.now();
    const token = newSecret();
    let placed: { id: string; reference: string; total: number; mails: string[]; crossed: boolean };
    try {
      placed = await this.prisma.$transaction(async (tx) => {
        const where = typeof cartToken === "object" && cartToken !== null ? { shopperId: cartToken.shopperId } : isSecret(cartToken) ? { tokenHash: hashSecret(cartToken) } : null;
        const cart = where ? await tx.cart.findFirst({ where: { ...where, storeId: scope.storeId }, select: { id: true, discountCode: true, touch: true } }) : null;
        if (!cart) throw blocked("empty");
        await tx.$queryRaw`SELECT id FROM carts WHERE id = ${cart.id}::uuid FOR UPDATE`;
        const lines = (await tx.cartLine.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: "asc" }, select: LINE_SELECT })).map((row) => ({ row, line: priceLine(row) }));
        const counted = lines.filter(({ line }) => line.counted > 0 && line.unitPrice !== null);
        if (lines.length === 0) throw blocked("empty");
        if (counted.length === 0) throw blocked("nothing_available");
        const subtotal = counted.reduce((sum, { line }) => sum + line.lineTotal, 0);
        // The discount is priced again here, as the cart did; a code this phone already used once is refused, not quietly dropped.
        const pricing = await this.discounts.price(scope.storeId, discountLines(lines.map(({ row }) => row)), subtotal, cart.discountCode, tx);
        // The last use went to another order since the cart was read: said as such, not as a changed total.
        if (pricing.code?.state === "used_up") throw usedUp();
        if (pricing.best?.rule.row.oncePerShopper && (await this.discounts.usedBy(scope.storeId, phone, tx)).has(pricing.best.rule.id)) throw alreadyUsed();
        const discount = pricing.best?.amount ?? 0;
        const { chosen } = waysFor([way], address?.governorate?.key ?? null, subtotal - discount, way.id);
        if (!chosen) throw new AppException(ErrorCode.shipping_way_unavailable, HttpStatus.CONFLICT, "The shipping way does not reach this address");
        const total = subtotal - discount + chosen.cost;
        if (total !== input.expectedTotal) {
          this.logger.info({ event: CommerceEvent.orderTotalChanged, storeId: scope.storeId }, "The total changed before the order was placed");
          throw new AppException(ErrorCode.order_total_changed, HttpStatus.CONFLICT, "The total is not the one the shopper saw", [{ field: "expectedTotal", rule: "changed" }]);
        }
        // The last source known: the browser's, else the one the cart was filled from.
        const source = await this.links.source(scope.storeId, touch, cart.touch);
        const shown = toWay(way);
        const wayCopy: WayCopy = { id: way.id, kind: way.kind, name: shown.name, cost: chosen.cost, freeOver: way.freeOver, deliveryTime: shown.deliveryTime, pickupAddress: shown.pickupAddress, price: way.price };
        const order = await tx.order.create({
          data: {
            storeId: scope.storeId,
            reference: await this.freeReference(tx, scope.storeId),
            channel: input.channel,
            language: input.language,
            ...(online ? { status: "awaiting_payment" as const, paymentMethod: "online" as const, heldAtPlacing: true } : {}),
            sourceKind: source.kind,
            linkId: source.linkId,
            currency: STORE_CURRENCY,
            subtotal,
            discount,
            discountCopy: pricing.best ? (this.discounts.copyOf(pricing.best.rule) as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
            shipping: chosen.cost,
            total,
            shopperName: shopper.data.name,
            shopperPhone: phone,
            shopperEmail: email,
            note: shopper.data.note,
            shippingWay: wayCopy as unknown as Prisma.InputJsonObject,
            address: address ? (address as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
            trackingTokenHash: hashSecret(token),
            trackingToken: token,
            placedAt: now,
            updatedAt: now,
            lines: {
              create: counted.map(({ row, line }, position) => ({
                variantId: row.variant.id,
                productId: row.variant.product.id,
                position,
                title: line.title as unknown as Prisma.InputJsonObject,
                options: line.options as unknown as Prisma.InputJsonArray,
                sku: row.variant.sku,
                unitPrice: line.unitPrice!,
                unitCost: row.variant.cost,
                quantity: line.counted,
                lineTotal: line.lineTotal,
                answers: line.answers as unknown as Prisma.InputJsonArray,
              })),
            },
          },
          select: { id: true, reference: true, total: true },
        });
        if (pricing.best) await this.discounts.use(tx, pricing.best.rule, order.id, phone, now);
        await tx.orderEvent.create({ data: { orderId: order.id, kind: "placed", at: now } });
        // Online: the stock is held while the shopper pays, nobody is told yet, and the cart stays until it is paid.
        let crossed = false;
        if (gateway) {
          crossed = (await moveStock(tx, scope.storeId, piecesByVariant(counted.map(({ row, line }) => ({ variantId: row.variant.id, quantity: line.counted }))), now, null)).crossed;
          await tx.orderPayment.create({ data: { orderId: order.id, storeId: scope.storeId, gateway: gateway.gateway.name, amount: total, currency: STORE_CURRENCY, holdUntil: new Date(now.getTime() + ONLINE_HOLD_MINUTES * 60 * 1000), createdAt: now, cartId: cart.id } });
        }
        const mails = gateway ? [] : await this.emails.write(tx, order.id, ["received", "new"]);
        // The key is written last: a second press waits here for the first and then finds its order.
        await tx.orderPlacing.create({ data: { storeId: scope.storeId, key: input.key, orderId: order.id, token, createdAt: now } });
        if (!gateway) await tx.cart.delete({ where: { id: cart.id } });
        return { ...order, mails, crossed };
      });
    } catch (error) {
      // A second press waits for the first: its cart is then gone, or its key taken. Either way the first one's order is the answer.
      const again = await this.repeated(scope, input.key);
      if (again) return again;
      throw error;
    }
    await this.limits.count(scope.storeId, phone, email);
    await this.emails.send(placed.mails);
    this.logger.info({ event: CommerceEvent.orderPlaced, storeId: scope.storeId, orderId: placed.id, channel: input.channel, payment: online ? "online" : "cash" }, "Order placed");
    if (placed.crossed) await this.payments.storeChanged(scope.storeId);
    const payUrl = gateway ? await this.payments.start(placed.id) : null;
    return { reference: placed.reference, token, chatPhone: input.channel === "chat" ? store.orderChatPhone : null, payUrl };
  }

  /** What the order's page shows, to whoever holds its link. */
  async summary(scope: StoreScope, reference: string, token: string): Promise<OrderSummaryDto> {
    if (!isSecret(token)) throw orderNotFound();
    const order = await this.prisma.order.findFirst({
      where: { storeId: scope.storeId, reference, trackingTokenHash: hashSecret(token) },
      select: {
        reference: true, status: true, paymentMethod: true, paymentStatus: true, paidAt: true, payment: { select: { state: true, payUrl: true, holdUntil: true } }, channel: true, placedAt: true, approvedAt: true, shippedAt: true, deliveredAt: true, endedAt: true, courier: true, trackingNumber: true, currency: true, subtotal: true, discount: true, discountCopy: true, shipping: true, total: true, shippingWay: true, shopperName: true,
        lines: { orderBy: { position: "asc" }, select: { title: true, options: true, answers: true, quantity: true, unitPrice: true, lineTotal: true } },
        store: { select: { orderChatPhone: true } },
      },
    });
    if (!order) throw orderNotFound();
    return {
      reference: order.reference,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      payment: order.payment ? { state: order.payment.state, payUrl: order.status === "awaiting_payment" ? order.payment.payUrl : null, holdUntil: order.payment.holdUntil.toISOString() } : null,
      channel: order.channel,
      placedAt: order.placedAt.toISOString(),
      currency: order.currency,
      minorUnits: minorUnits(order.currency),
      lines: order.lines.map((line) => ({ title: textOf(line.title), options: line.options as unknown as OrderSummaryDto["lines"][number]["options"], answers: line.answers as unknown as OrderSummaryDto["lines"][number]["answers"], quantity: line.quantity, unitPrice: line.unitPrice, lineTotal: line.lineTotal })),
      subtotal: order.subtotal,
      discount: orderDiscountOf(order),
      shipping: order.shipping,
      total: order.total,
      way: wayOf(order.shippingWay),
      shopperName: order.shopperName,
      chatPhone: order.channel === "chat" ? order.store.orderChatPhone : null,
      steps: stepsOf(order),
      courier: order.shippedAt ? order.courier : null,
      trackingNumber: order.shippedAt ? order.trackingNumber : null,
    };
  }

  /** For staff: counts only. */
  async numbers(): Promise<CheckoutNumbersDto> {
    const since = new Date(this.clock.now().getTime() - 7 * 24 * HOUR_MS);
    const [storesTakingOrders, carts, ordersLast7Days, chatOrdersLast7Days, linkOrdersLast7Days, campaignsWithCost] = await Promise.all([
      this.prisma.store.count({ where: { shippingWays: { some: {} } } }),
      this.prisma.cart.count({ where: { lines: { some: {} } } }),
      this.prisma.order.count({ where: { placedAt: { gte: since } } }),
      this.prisma.order.count({ where: { placedAt: { gte: since }, channel: "chat" } }),
      this.prisma.order.count({ where: { placedAt: { gte: since }, sourceKind: "link" } }),
      this.prisma.campaignCost.count(),
    ]);
    return { storesTakingOrders, carts, ordersLast7Days, chatOrdersLast7Days, linkOrdersLast7Days, campaignsWithCost };
  }

  /** The order a key already placed in this store within its day, answered as the first time. */
  private async repeated(scope: StoreScope, key: string): Promise<PlacedOrderDto | null> {
    const since = new Date(this.clock.now().getTime() - PLACING_KEY_HOURS * HOUR_MS);
    const placing = await this.prisma.orderPlacing.findFirst({ where: { storeId: scope.storeId, key, createdAt: { gt: since } }, select: { orderId: true, token: true } });
    if (!placing) return null;
    const order = await this.prisma.order.findUnique({ where: { id: placing.orderId }, select: { reference: true, channel: true, status: true, payment: { select: { payUrl: true } }, store: { select: { orderChatPhone: true } } } });
    if (!order) return null;
    this.logger.info({ event: CommerceEvent.orderRepeated, storeId: scope.storeId, orderId: placing.orderId }, "The same order was asked for again");
    return { reference: order.reference, token: placing.token, chatPhone: order.channel === "chat" ? order.store.orderChatPhone : null, payUrl: order.status === "awaiting_payment" ? (order.payment?.payUrl ?? null) : null };
  }

  /** A reference no order of this store has. Drawn at random; two the same in one store is a one-in-a-trillion draw, tried again. */
  private async freeReference(tx: Prisma.TransactionClient, storeId: string): Promise<string> {
    for (;;) {
      const reference = referenceOf(randomBytes(8));
      if (!(await tx.order.findFirst({ where: { storeId, reference }, select: { id: true } }))) return reference;
    }
  }
}

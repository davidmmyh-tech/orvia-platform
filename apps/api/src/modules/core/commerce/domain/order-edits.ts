import { randomBytes, randomUUID } from "node:crypto";
import { HttpStatus, Injectable } from "@nestjs/common";
import { type PlacedAddress, readAddress, shopperSchema } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { LINE_SELECT, type LineRow, priceLine } from "./carts";
import { Catalogs } from "./catalogs";
import type { CartWayDto } from "./checkout.dto";
import { referenceOf } from "./checkout-rules";
import { CommerceEvent } from "./commerce.events";
import { amountAgain, type DiscountCopy } from "./discount-rules";
import { refused } from "./errors";
import { orderNotFound } from "./merchant-orders";
import { OrderEmails } from "./order-emails";
import { editable, holdsStock, shippingFor, stockDeltas } from "./order-rules";
import { moveStock } from "./order-stock";
import type { EditOrderDto, TypedOrderDto, TypeOrderDto } from "./orders.dto";
import { hashSecret, newSecret } from "./secrets";
import { toWay } from "./shipping";
import { StoreCatalog } from "./store-catalog";
import { STORE_COUNTRY, STORE_CURRENCY } from "./catalog-rules";

/** The way an order goes with, as it keeps it: what it showed, and its price and free-over amount to work its cost out again after an edit. */
export type WayCopy = CartWayDto & { price?: number };

/**
 * Changing a store's order, and typing one in (docs/features/commerce/orders.md). Until it ships the
 * merchant can change its quantities, take lines away and fix its address; the API works its totals
 * out again from the order's own prices (what the shopper agreed to), and an approved order's stock
 * follows. An order typed in for a shopper who called or wrote is priced from the catalog now and
 * waits for approval like any other.
 */
@Injectable()
export class OrderEdits {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly emails: OrderEmails,
    private readonly storeCatalog: StoreCatalog,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OrderEdits.name);
  }

  async edit(workspaceId: string, orderId: string, input: EditOrderDto, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const now = this.clock.now();
    const { mails, crossed } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findFirst({ where: { id: orderId, storeId: store.id }, select: { status: true, paymentMethod: true, shippingWay: true, address: true, total: true, discountCopy: true, lines: { orderBy: { position: "asc" }, select: { id: true, variantId: true, productId: true, quantity: true, unitPrice: true } } } });
      if (!order) throw orderNotFound();
      if (!editable(order)) throw new AppException(ErrorCode.order_not_editable, HttpStatus.CONFLICT, "An order that shipped, ended or was paid online cannot change", [{ field: order.paymentMethod === "online" ? "paymentMethod" : "status", rule: order.paymentMethod === "online" ? "online" : order.status }]);

      const wanted = new Map((input.lines ?? []).map((line) => [line.id, line.quantity]));
      const known = new Set(order.lines.map((line) => line.id));
      const unknown = (input.lines ?? []).findIndex((line) => !known.has(line.id));
      if (unknown >= 0) throw refused([{ field: `lines.${String(unknown)}.id`, rule: "unknown" }]);
      const after = order.lines.map((line) => ({ ...line, quantity: wanted.get(line.id) ?? line.quantity })).filter((line) => line.quantity > 0);
      if (after.length === 0) throw refused([{ field: "lines", rule: "empty" }]);

      const way = order.shippingWay as unknown as WayCopy;
      let address = order.address as unknown as PlacedAddress | null;
      if (input.address) {
        if (way.kind !== "delivery") throw refused([{ field: "address", rule: "not_taken" }]);
        const read = readAddress(STORE_COUNTRY, input.address);
        if ("problems" in read) throw refused(read.problems.map((problem) => ({ field: `address.${problem.field}`, rule: problem.problem })));
        address = read.address;
      }

      const moved = holdsStock(order.status) ? await moveStock(tx, store.id, stockDeltas(order.lines, after), now, actorId) : { crossed: false };
      const subtotal = after.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
      // The discount it was placed with, priced again by its own copy (commerce/discounts.md); shipping is free over its amount after it.
      const copy = order.discountCopy as DiscountCopy | null;
      const discount = copy ? amountAgain(copy, after, subtotal) : 0;
      const shipping = shippingFor({ price: way.price ?? way.cost, freeOver: way.freeOver }, subtotal - discount);
      await tx.orderLine.deleteMany({ where: { orderId, id: { notIn: after.map((line) => line.id) } } });
      for (const [position, line] of after.entries()) await tx.orderLine.update({ where: { id: line.id }, data: { quantity: line.quantity, lineTotal: line.unitPrice * line.quantity, position } });
      await tx.order.update({ where: { id: orderId }, data: { subtotal, discount, shipping, total: subtotal - discount + shipping, address: address ? (address as unknown as Prisma.InputJsonObject) : Prisma.DbNull, updatedAt: now } });
      await tx.orderEvent.create({ data: { orderId, kind: "edited", byId: actorId, at: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.orderEdited, target: { type: AuditTarget.order, id: orderId }, before: { total: order.total, lines: order.lines.length }, after: { total: subtotal - discount + shipping, lines: after.length, address: input.address !== undefined } }, tx);
      return { mails: await this.emails.write(tx, orderId, ["changed"]), crossed: moved.crossed };
    });
    this.logger.info({ event: CommerceEvent.orderEdited, workspaceId, storeId: store.id, orderId, actorId }, "Order edited");
    await this.emails.send(mails);
    if (crossed) await this.storeCatalog.changed(workspaceId);
  }

  /** An order the merchant types in for a shopper. Priced from the catalog now; it waits to be approved like any other. */
  async type(workspaceId: string, input: TypeOrderDto, actorId: string): Promise<TypedOrderDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const country = STORE_COUNTRY;
    const problems: { field: string; rule: string }[] = [];
    // A typed order may have no email; one given is checked like any shopper's.
    const given = Boolean(input.shopper.email?.trim());
    const shopper = (given ? shopperSchema(country) : shopperSchema(country).omit({ email: true })).safeParse(input.shopper);
    if (!shopper.success) for (const issue of shopper.error.issues) problems.push({ field: `shopper.${String(issue.path[0])}`, rule: issue.path[0] === "phone" ? "invalid" : issue.code === "too_small" ? "required" : "invalid" });
    const way = await this.prisma.shippingWay.findFirst({ where: { id: input.way, storeId: store.id }, select: { id: true, kind: true, name: true, price: true, freeOver: true, zones: true, deliveryTime: true, pickupAddress: true } });
    if (!way) problems.push({ field: "way", rule: "unknown" });
    let address: PlacedAddress | null = null;
    if (way?.kind === "delivery") {
      const read = readAddress(country, input.address ?? {});
      if ("problems" in read) for (const problem of read.problems) problems.push({ field: `address.${problem.field}`, rule: problem.problem });
      else address = read.address;
    }
    const variants = await this.prisma.productVariant.findMany({ where: { id: { in: input.lines.map((line) => line.variantId) }, product: { storeId: store.id } }, select: LINE_SELECT.variant.select });
    const byId = new Map(variants.map((variant) => [variant.id, variant]));
    const lines = input.lines.flatMap((line, index) => {
      const variant = byId.get(line.variantId);
      if (!variant) {
        problems.push({ field: `lines.${String(index)}.variantId`, rule: "unknown" });
        return [];
      }
      const priced = priceLine({ id: randomUUID(), quantity: line.quantity, answers: {}, variant } as LineRow);
      if (priced.state === "unavailable" || priced.unitPrice === null) problems.push({ field: `lines.${String(index)}.variantId`, rule: "unavailable" });
      else if (priced.state === "fewer_left") problems.push({ field: `lines.${String(index)}.quantity`, rule: "not_enough_stock" });
      return [{ variant, priced }];
    });
    const campaign = input.campaignId ? await this.prisma.campaign.findFirst({ where: { id: input.campaignId, workspaceId }, select: { id: true, title: true } }) : null;
    if (input.campaignId && !campaign) problems.push({ field: "campaignId", rule: "unknown" });
    if (problems.length > 0 || !shopper.success || !way) throw refused(problems);

    const subtotal = lines.reduce((sum, { priced }) => sum + priced.unitPrice! * priced.quantity, 0);
    const shipping = shippingFor(way, subtotal);
    const shown = toWay(way);
    const wayCopy: WayCopy = { id: way.id, kind: way.kind, name: shown.name, cost: shipping, freeOver: way.freeOver, deliveryTime: shown.deliveryTime, pickupAddress: shown.pickupAddress, price: way.price };
    const now = this.clock.now();
    const token = newSecret();
    const { order, mails } = await this.prisma.$transaction(async (tx) => {
      let reference = referenceOf(randomBytes(8));
      while (await tx.order.findFirst({ where: { storeId: store.id, reference }, select: { id: true } })) reference = referenceOf(randomBytes(8));
      const created = await tx.order.create({
        data: {
          storeId: store.id,
          reference,
          channel: "typed",
          language: input.language,
          currency: STORE_CURRENCY,
          subtotal,
          shipping,
          total: subtotal + shipping,
          shopperName: shopper.data.name,
          shopperPhone: shopper.data.phone,
          shopperEmail: "email" in shopper.data ? String(shopper.data.email) : "",
          note: shopper.data.note,
          shippingWay: wayCopy as unknown as Prisma.InputJsonObject,
          address: address ? (address as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
          trackingTokenHash: hashSecret(token),
          trackingToken: token,
          placedAt: now,
          updatedAt: now,
          createdById: actorId,
          typedCampaignId: campaign?.id ?? null,
          typedCampaignTitle: campaign?.title ?? null,
          typedChannel: input.cameFrom ?? null,
          lines: {
            create: lines.map(({ variant, priced }, position) => ({
              variantId: variant.id,
              productId: variant.product.id,
              position,
              title: priced.title as unknown as Prisma.InputJsonObject,
              options: priced.options as unknown as Prisma.InputJsonArray,
              sku: variant.sku,
              unitPrice: priced.unitPrice!,
              unitCost: variant.cost,
              quantity: priced.quantity,
              lineTotal: priced.unitPrice! * priced.quantity,
            })),
          },
          events: { create: { kind: "placed", byId: actorId, at: now } },
        },
        select: { id: true, reference: true },
      });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.orderTyped, target: { type: AuditTarget.order, id: created.id }, after: { total: subtotal + shipping, lines: lines.length } }, tx);
      return { order: created, mails: await this.emails.write(tx, created.id, ["received"]) };
    });
    this.logger.info({ event: CommerceEvent.orderTyped, workspaceId, storeId: store.id, orderId: order.id, actorId }, "Order typed in");
    await this.emails.send(mails);
    return order;
  }
}

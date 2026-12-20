import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { OrderPaymentStatus, OrderStatus } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { Discounts } from "./discounts";
import { refused } from "./errors";
import { orderNotFound } from "./merchant-orders";
import { OrderEmails } from "./order-emails";
import { canPay, moveOf } from "./order-rules";
import { moveStock, negate, piecesByVariant } from "./order-stock";
import type { MoveOrderDto, SetCourierDto, SetMerchantNoteDto, SetPaymentDto } from "./orders.dto";
import { StoreCatalog } from "./store-catalog";

const notAllowed = (from: string) => new AppException(ErrorCode.order_move_not_allowed, HttpStatus.CONFLICT, "The order cannot move there from where it is", [{ field: "to", rule: from }]);
const tidy = (value: string | undefined): string | null => (value?.trim() ? value.trim() : null);

/**
 * How a store's order moves (docs/features/commerce/orders.md). Each arrow of the diagram is one
 * entry of `moveOf`; this carries it out in one transaction: the order is locked, approval takes the
 * lines from stock (or is refused with `not_enough_stock` and nothing changes), a cancelled approved
 * order gives them back, a return or a refusal gives them back when the merchant says so, delivery
 * marks a cash order paid. Each change is an event on the order, an audit event, and the shopper's
 * email, written in the same transaction.
 */
@Injectable()
export class OrderFlow {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    private readonly emails: OrderEmails,
    private readonly storeCatalog: StoreCatalog,
    private readonly discounts: Discounts,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OrderFlow.name);
  }

  async move(workspaceId: string, orderId: string, input: MoveOrderDto, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const now = this.clock.now();
    const { mails, crossed, from } = await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, store.id, orderId);
      const effect = moveOf(order.status, input.to);
      if (!effect) {
        this.logger.info({ event: CommerceEvent.orderMoveRefused, orderId, from: order.status, to: input.to }, "An order move that is not in the diagram was refused");
        throw notAllowed(order.status);
      }
      if (effect.stock === "choose" && input.restock === undefined) throw refused([{ field: "restock", rule: "required" }]);

      const pieces = piecesByVariant(await tx.orderLine.findMany({ where: { orderId }, select: { variantId: true, quantity: true } }));
      let moved = { crossed: false };
      if (effect.stock === "reserve") moved = await moveStock(tx, store.id, pieces, now, actorId);
      if (effect.stock === "release" || (effect.stock === "choose" && input.restock)) moved = await moveStock(tx, store.id, negate(pieces), now, actorId);

      const pays = effect.paysCash && order.paymentMethod === "cash" && order.paymentStatus === "unpaid";
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: input.to,
          [effect.stamp]: now,
          updatedAt: now,
          ...(pays ? { paymentStatus: "paid", paidAt: now } : {}),
          ...(effect.stock === "choose" ? { restocked: input.restock } : {}),
          ...(input.to === "shipped" ? { courier: tidy(input.courier) ?? order.courier, trackingNumber: tidy(input.trackingNumber) ?? order.trackingNumber } : {}),
        },
      });
      // Declined or cancelled before it shipped: its discount use goes back (owner, 2026-12-20).
      if (input.to === "declined" || input.to === "cancelled") await this.discounts.giveBack(tx, orderId);
      if (input.to === "shipped") await tx.$executeRaw`UPDATE order_lines SET fulfilled_quantity = quantity WHERE order_id = ${orderId}::uuid`;
      await tx.orderEvent.create({ data: { orderId, kind: "status", from: order.status, to: input.to, byId: actorId, at: now } });
      if (pays) await tx.orderEvent.create({ data: { orderId, kind: "payment", from: "unpaid", to: "paid", byId: actorId, at: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.orderMoved, target: { type: AuditTarget.order, id: orderId }, before: { status: order.status }, after: { status: input.to, ...(effect.stock === "choose" ? { restocked: input.restock } : {}), ...(pays ? { paymentStatus: "paid" } : {}) } }, tx);
      return { mails: await this.emails.write(tx, orderId, [effect.email]), crossed: moved.crossed, from: order.status };
    });
    this.logger.info({ event: CommerceEvent.orderMoved, workspaceId, storeId: store.id, orderId, from, to: input.to, actorId }, "Order moved");
    await this.emails.send(mails);
    if (crossed) await this.storeCatalog.changed(workspaceId);
  }

  /** The merchant marks what was paid by hand: paid, undone, or the money given back. */
  async setPayment(workspaceId: string, orderId: string, input: SetPaymentDto, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, store.id, orderId);
      if (!canPay(order.paymentStatus, input.to)) throw new AppException(ErrorCode.order_payment_not_allowed, HttpStatus.CONFLICT, "The payment cannot change that way", [{ field: "to", rule: order.paymentStatus }]);
      const paidAt = input.to === "paid" ? now : input.to === "unpaid" ? null : order.paidAt;
      await tx.order.update({ where: { id: orderId }, data: { paymentStatus: input.to, paidAt, updatedAt: now } });
      await tx.orderEvent.create({ data: { orderId, kind: "payment", from: order.paymentStatus, to: input.to, byId: actorId, at: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.orderPaymentSet, target: { type: AuditTarget.order, id: orderId }, before: { paymentStatus: order.paymentStatus }, after: { paymentStatus: input.to } }, tx);
    });
    this.logger.info({ event: CommerceEvent.orderPaymentSet, workspaceId, orderId, to: input.to, actorId }, "Order payment set");
  }

  /** Who carries it and its number: shown on the shopper's page. */
  async setCourier(workspaceId: string, orderId: string, input: SetCourierDto, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const order = await this.lock(tx, store.id, orderId);
      const after = { courier: tidy(input.courier), trackingNumber: tidy(input.trackingNumber) };
      await tx.order.update({ where: { id: orderId }, data: { ...after, updatedAt: now } });
      await tx.orderEvent.create({ data: { orderId, kind: "courier", byId: actorId, at: now } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.orderCourierSet, target: { type: AuditTarget.order, id: orderId }, before: { courier: order.courier !== null, trackingNumber: order.trackingNumber !== null }, after: { courier: after.courier !== null, trackingNumber: after.trackingNumber !== null } }, tx);
    });
    this.logger.info({ event: CommerceEvent.orderCourierSet, workspaceId, orderId, actorId }, "Order courier set");
  }

  /** The merchant's own words about the order; the shopper never sees them. */
  async setNote(workspaceId: string, orderId: string, input: SetMerchantNoteDto, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    const { count } = await this.prisma.order.updateMany({ where: { id: orderId, storeId: store.id }, data: { merchantNote: input.note.trim(), updatedAt: this.clock.now() } });
    if (count === 0) throw orderNotFound();
    this.logger.info({ event: CommerceEvent.orderNoteSaved, workspaceId, orderId, actorId }, "Order note saved");
  }

  private async lock(tx: Parameters<Parameters<PrismaService["$transaction"]>[0]>[0], storeId: string, orderId: string) {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    const order = await tx.order.findFirst({ where: { id: orderId, storeId }, select: { status: true, paymentStatus: true, paymentMethod: true, paidAt: true, courier: true, trackingNumber: true } });
    if (!order) throw orderNotFound();
    return order as { status: OrderStatus; paymentStatus: OrderPaymentStatus; paymentMethod: "cash"; paidAt: Date | null; courier: string | null; trackingNumber: string | null };
  }
}

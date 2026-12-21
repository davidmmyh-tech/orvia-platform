import { HttpStatus, Injectable } from "@nestjs/common";
import { orderPageAddress } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AppConfig } from "@/config/app-config";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderRejected } from "@/infra/providers/provider-error";
import type { GatewayPayment, IncomingGatewayMessage } from "@/infra/providers/store-payments/store-payments.port";
import { StoreAddresses } from "@/modules/core/sites/sites.module";
import { CommerceEvent } from "./commerce.events";
import { Discounts } from "./discounts";
import { GatewayAccounts } from "./gateway-accounts";
import { RECONCILE_DAYS, sameAsAsked, stepsOf } from "./online-payment-rules";
import type { OnlinePaymentNumbersDto } from "./online-payment.dto";
import { OrderEmails } from "./order-emails";
import { moveStock, negate, piecesByVariant } from "./order-stock";
import { hashSecret, isSecret } from "./secrets";
import { StoreCatalog } from "./store-catalog";

type Tx = Prisma.TransactionClient;
const DAY_MS = 24 * 60 * 60 * 1000;
/** How many held payments one sweep looks at; the rest wait for the next minute. */
const SWEEP_BATCH = 100;

/** What became of a gateway's message. */
export type MessageOutcome = "unknown_store" | "refused" | "applied" | "repeat" | "mismatch" | "ignored" | "unknown_payment";

/**
 * Online orders' payments on their store's own gateway (docs/features/commerce/online-payment.md).
 * Starting one sends the shopper to the gateway's page with the order holding its stock; the
 * gateway's signed message, or its answer when asked with the store's keys, is the only thing that
 * marks it paid, failed or refunded, and only when the store, order, payment, amount and currency
 * match what was asked. Not paid within its hold, the order ends and its stock is back.
 */
@Injectable()
export class OnlinePayments {
  constructor(
    private readonly prisma: PrismaService,
    private readonly addresses: StoreAddresses,
    private readonly accounts: GatewayAccounts,
    private readonly emails: OrderEmails,
    private readonly discounts: Discounts,
    private readonly storeCatalog: StoreCatalog,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OnlinePayments.name);
  }

  /**
   * Asks the gateway for its page, for an order just placed to be paid online. When it cannot
   * start, the order ends at once (its stock back, its placing key free) and the shopper is told
   * to pay another way: `store_payment_unavailable`.
   */
  async start(orderId: string): Promise<string> {
    const payment = await this.prisma.orderPayment.findUniqueOrThrow({
      where: { orderId },
      select: { id: true, storeId: true, amount: true, currency: true, payUrl: true, order: { select: { reference: true, language: true, trackingToken: true, store: { select: { id: true, workspaceId: true, slug: true, defaultLanguage: true } } } } },
    });
    if (payment.payUrl) return payment.payUrl;
    const live = await this.accounts.live(payment.storeId);
    const order = payment.order;
    const base = await this.addresses.urlOf(order.store);
    try {
      if (!live || !base || !order.trackingToken) throw new Error("No gateway or no store address to come back to");
      const language = order.language === "ar" ? "ar" : "en";
      const started = await live.gateway.start(live.keys, {
        paymentId: payment.id,
        storeId: payment.storeId,
        orderId,
        amount: payment.amount,
        currency: payment.currency,
        description: `${order.store.slug ?? ""} ${order.reference}`.trim(),
        returnUrl: `${base}${orderPageAddress(language, order.store.defaultLanguage === "ar" ? "ar" : "en", order.reference, order.trackingToken)}`,
        messageUrl: `${this.config.get("API_PUBLIC_URL")}/v1/store-payments/${payment.storeId}/${live.gateway.name}/messages`,
      });
      await this.prisma.orderPayment.update({ where: { id: payment.id }, data: { gatewayPaymentId: started.gatewayPaymentId, payUrl: started.payUrl, state: "pending" } });
      this.logger.info({ event: CommerceEvent.paymentStarted, storeId: payment.storeId, orderId, gateway: live.gateway.name }, "An online payment started");
      return started.payUrl;
    } catch (error) {
      this.logger.warn({ event: CommerceEvent.paymentStartFailed, storeId: payment.storeId, orderId, errorCode: (error as { errorCode?: string }).errorCode ?? "no_gateway" }, "An online payment could not start: the order ended");
      await this.accounts.stopIfRefused(payment.storeId, error);
      await this.end(orderId, "failed", { freeKey: true });
      throw new AppException(ErrorCode.store_payment_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The online payment could not start");
    }
  }

  /** The shopper came back from the gateway: ask it where the payment stands. Never throws; the order's page shows what is known. */
  async check(storeId: string, reference: string, token: string): Promise<void> {
    if (!isSecret(token)) return;
    const order = await this.prisma.order.findFirst({ where: { storeId, reference, trackingTokenHash: hashSecret(token) }, select: { id: true, status: true } });
    if (order?.status !== "awaiting_payment") return;
    await this.ask(order.id);
  }

  /** A gateway's message to one store. The same message twice changes nothing. */
  async receive(storeId: string, gatewayName: string, message: IncomingGatewayMessage): Promise<MessageOutcome> {
    const live = await this.accounts.keysFor(storeId, gatewayName);
    if (!live) return "unknown_store";
    let read;
    try {
      read = live.gateway.readMessage(live.keys, message);
    } catch (error) {
      if (!(error instanceof ProviderRejected)) throw error;
      this.logger.warn({ event: CommerceEvent.messageRefused, storeId, gateway: gatewayName }, "A gateway message's signature was refused");
      return "refused";
    }
    const at = this.clock.now();
    const kept = await this.prisma.storeGatewayMessage.createMany({ data: [{ storeId, gateway: gatewayName, messageId: read.messageId, outcome: "received", receivedAt: at }], skipDuplicates: true });
    if (kept.count === 0) {
      this.logger.info({ event: CommerceEvent.messageRepeated, storeId, gateway: gatewayName }, "A gateway message came again: nothing changed");
      return "repeat";
    }
    const outcome: MessageOutcome = read.kind === "ignored" ? "ignored" : await this.apply(storeId, read.payment);
    await this.prisma.storeGatewayMessage.updateMany({ where: { storeId, gateway: gatewayName, messageId: read.messageId }, data: { outcome } });
    return outcome;
  }

  /**
   * Every minute: payments whose hold ran out. The gateway is asked once more (a message may have
   * been missed); still not paid, the order ends and its stock is back.
   */
  async sweep(): Promise<void> {
    const due = await this.prisma.orderPayment.findMany({ where: { state: { in: ["starting", "pending"] }, holdUntil: { lte: this.clock.now() } }, orderBy: { holdUntil: "asc" }, take: SWEEP_BATCH, select: { orderId: true } });
    for (const { orderId } of due) {
      await this.ask(orderId);
      await this.end(orderId, "expired", { freeKey: false });
    }
    if (due.length > 0) this.logger.info({ event: CommerceEvent.paymentsSwept, ended: due.length }, "Online payments whose hold ran out were looked at");
  }

  /** Every day: the gateway is asked about the payments of the last days, for messages that never came (a refund, a late payment). */
  async reconcile(): Promise<number> {
    const since = new Date(this.clock.now().getTime() - RECONCILE_DAYS * DAY_MS);
    const rows = await this.prisma.orderPayment.findMany({ where: { createdAt: { gte: since }, gatewayPaymentId: { not: null }, state: { in: ["pending", "paid", "expired", "failed"] } }, select: { orderId: true } });
    for (const { orderId } of rows) await this.ask(orderId);
    return rows.length;
  }

  /** Asks the gateway about one order's payment and applies the answer. Failures are logged and wait for the next time. */
  private async ask(orderId: string): Promise<void> {
    const payment = await this.prisma.orderPayment.findUnique({ where: { orderId }, select: { storeId: true, gateway: true, gatewayPaymentId: true } });
    if (!payment?.gatewayPaymentId) return;
    const live = await this.accounts.keysFor(payment.storeId, payment.gateway);
    if (!live) return;
    try {
      await this.apply(payment.storeId, await live.gateway.read(live.keys, payment.gatewayPaymentId));
    } catch (error) {
      this.logger.warn({ event: CommerceEvent.paymentReadFailed, storeId: payment.storeId, orderId, errorCode: (error as { errorCode?: string }).errorCode ?? "unknown" }, "The gateway could not be asked about a payment");
      await this.accounts.stopIfRefused(payment.storeId, error);
    }
  }

  /** What the gateway says, applied once and only when it is about the payment we asked for. */
  private async apply(storeId: string, told: GatewayPayment): Promise<MessageOutcome> {
    const now = this.clock.now();
    const result = await this.prisma.$transaction(async (tx) => {
      const asked = await tx.orderPayment.findUnique({ where: { id: told.paymentId }, select: { id: true, storeId: true, orderId: true, amount: true, currency: true, state: true, cartId: true } });
      if (!asked) return { outcome: "unknown_payment" as const };
      if (asked.storeId !== storeId || !sameAsAsked(asked, told)) return { outcome: "mismatch" as const, orderId: asked.orderId };
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${asked.orderId}::uuid FOR UPDATE`;
      const state = (await tx.orderPayment.findUniqueOrThrow({ where: { id: asked.id }, select: { state: true } })).state;
      const mails: string[] = [];
      let crossed = false;
      for (const step of stepsOf(state, told.status)) {
        if (step === "paid") mails.push(...(await this.paid(tx, asked.id, asked.orderId, asked.cartId, now)));
        if (step === "late_paid") await this.latePaid(tx, asked.id, asked.orderId, now);
        if (step === "refunded") await this.refunded(tx, asked.id, asked.orderId, now);
        if (step === "failed") crossed = (await this.ended(tx, asked.orderId, "failed", now)).crossed || crossed;
      }
      return { outcome: "applied" as const, orderId: asked.orderId, mails, crossed, steps: stepsOf(state, told.status) };
    });
    if (result.outcome === "mismatch") {
      this.logger.warn({ event: CommerceEvent.messageMismatch, storeId, orderId: result.orderId }, "A gateway's word did not match the payment asked for: nothing was marked");
      return "mismatch";
    }
    if (result.outcome !== "applied") return result.outcome;
    for (const step of result.steps) this.logger.info({ event: step === "paid" ? CommerceEvent.paymentPaid : step === "late_paid" ? CommerceEvent.paymentLatePaid : step === "refunded" ? CommerceEvent.paymentRefunded : CommerceEvent.paymentEnded, storeId, orderId: result.orderId, step }, "An online payment moved");
    await this.emails.send(result.mails);
    if (result.crossed) await this.storeChanged(storeId);
    return "applied";
  }

  /** Paid in time: the hold becomes the order's, it reaches the merchant as `received`, and the cart it came from is emptied. */
  private async paid(tx: Tx, paymentId: string, orderId: string, cartId: string | null, now: Date): Promise<string[]> {
    await tx.orderPayment.update({ where: { id: paymentId }, data: { state: "paid", settledAt: now, payUrl: null } });
    await tx.order.update({ where: { id: orderId }, data: { status: "received", paymentStatus: "paid", paidAt: now, updatedAt: now } });
    await tx.orderEvent.create({ data: { orderId, kind: "payment", from: "unpaid", to: "paid", at: now } });
    if (cartId) await tx.cart.deleteMany({ where: { id: cartId } });
    return this.emails.write(tx, orderId, ["received", "new"]);
  }

  /** Money that came after the order ended: marked, so the merchant sees it and gives it back in their gateway. */
  private async latePaid(tx: Tx, paymentId: string, orderId: string, now: Date): Promise<void> {
    await tx.orderPayment.update({ where: { id: paymentId }, data: { state: "paid", settledAt: now } });
    await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "paid", paidAt: now, updatedAt: now } });
    await tx.orderEvent.create({ data: { orderId, kind: "payment", from: "unpaid", to: "paid", at: now } });
  }

  /** Refunded by the merchant in their gateway: the order says so. Orvistra sends no money. */
  private async refunded(tx: Tx, paymentId: string, orderId: string, now: Date): Promise<void> {
    await tx.orderPayment.update({ where: { id: paymentId }, data: { state: "refunded", settledAt: now } });
    await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "refunded", updatedAt: now } });
    await tx.orderEvent.create({ data: { orderId, kind: "payment", from: "paid", to: "refunded", at: now } });
  }

  /** Ends a payment that is still waiting, and its order with it, in its own transaction. */
  private async end(orderId: string, state: "failed" | "expired", options: { freeKey: boolean }): Promise<void> {
    const now = this.clock.now();
    const { crossed, storeId } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const ended = await this.ended(tx, orderId, state, now);
      // A shopper whose payment could not start may place the same checkout again, with cash.
      if (options.freeKey && ended.ended) await tx.orderPlacing.deleteMany({ where: { orderId } });
      return ended;
    });
    if (crossed && storeId) await this.storeChanged(storeId);
  }

  /** The order, if it still waits for this payment, ends as `cancelled`: its stock back and its discount use given back. Nobody is emailed: nobody was told of it. */
  private async ended(tx: Tx, orderId: string, state: "failed" | "expired", now: Date): Promise<{ ended: boolean; crossed: boolean; storeId: string | null }> {
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { status: true, storeId: true, lines: { select: { variantId: true, quantity: true } } } });
    const payment = await tx.orderPayment.findUnique({ where: { orderId }, select: { state: true } });
    if (order?.status !== "awaiting_payment" || !payment || (payment.state !== "starting" && payment.state !== "pending")) return { ended: false, crossed: false, storeId: order?.storeId ?? null };
    const moved = await moveStock(tx, order.storeId, negate(piecesByVariant(order.lines)), now, null);
    await tx.order.update({ where: { id: orderId }, data: { status: "cancelled", endedAt: now, updatedAt: now } });
    await tx.orderPayment.update({ where: { orderId }, data: { state, settledAt: now, payUrl: null } });
    await tx.orderEvent.create({ data: { orderId, kind: "status", from: "awaiting_payment", to: "cancelled", at: now } });
    await this.discounts.giveBack(tx, orderId);
    return { ended: true, crossed: moved.crossed, storeId: order.storeId };
  }

  /** For staff: counts only. */
  async numbers(): Promise<OnlinePaymentNumbersDto> {
    const since = new Date(this.clock.now().getTime() - 7 * DAY_MS);
    const [storesConnected, storesStopped, awaiting, paidLast7Days, endedUnpaidLast7Days, mismatchesLast7Days] = await Promise.all([
      this.prisma.storeGatewayAccount.count(),
      this.prisma.storeGatewayAccount.count({ where: { state: "stopped" } }),
      this.prisma.order.count({ where: { status: "awaiting_payment" } }),
      this.prisma.orderPayment.count({ where: { createdAt: { gte: since }, state: { in: ["paid", "refunded"] } } }),
      this.prisma.orderPayment.count({ where: { createdAt: { gte: since }, state: { in: ["failed", "expired"] } } }),
      this.prisma.storeGatewayMessage.count({ where: { receivedAt: { gte: since }, outcome: "mismatch" } }),
    ]);
    return { storesConnected, storesStopped, awaiting, paidLast7Days, endedUnpaidLast7Days, mismatchesLast7Days };
  }

  /** A held or given-back stock crossed zero: the store's pages are drawn again. */
  async storeChanged(storeId: string): Promise<void> {
    const store = await this.prisma.store.findUnique({ where: { id: storeId }, select: { workspaceId: true } });
    if (store) await this.storeCatalog.changed(store.workspaceId);
  }
}

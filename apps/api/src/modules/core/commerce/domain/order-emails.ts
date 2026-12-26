import { randomUUID } from "node:crypto";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { AppConfig } from "@/config/app-config";
import { formatMoney, type Language, orderPageAddress, textIn } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { PrismaService } from "@/infra/database/prisma.service";
import { Briefs, BusinessDetails } from "@/modules/core/brief/brief.module";
import { type EmailMessage, Notifications, type StoreOrderMail } from "@/modules/core/notifications/notifications.module";
import { Outbox, type OutboxWriter } from "@/modules/core/outbox/outbox.module";
import { StoreAddresses } from "@/modules/core/sites/sites.module";
import { minorUnits, STORE_COUNTRY } from "./catalog-rules";
import { CommerceEvent } from "./commerce.events";
import type { OrderEmail } from "./order-rules";

export const ORDER_EMAIL = "order.email";

/** Which email: one of the shopper's steps, or the owner's "new order". */
export type OrderMail = OrderEmail | "received" | "changed" | "new";

interface OrderEmailRow {
  orderId: string;
  mail: OrderMail;
  /** Names this one email, so a retry never sends it twice. */
  key: string;
}

const language = (value: string | null | undefined): Language => (value === "ar" ? "ar" : "en");

/**
 * The emails about a store's order (docs/features/commerce/orders.md): to the shopper at every step
 * they wait on, and to the store's owner when one arrives. Each is an outbox row written in the
 * change's own transaction, so an order that changed always tells its shopper, and an email is
 * never sent for a change that was rolled back. The email says the order as it is when it is sent.
 */
@Injectable()
export class OrderEmails implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly addresses: StoreAddresses,
    private readonly outbox: Outbox,
    private readonly notifications: Notifications,
    private readonly briefs: Briefs,
    private readonly details: BusinessDetails,
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OrderEmails.name);
  }

  onModuleInit(): void {
    this.outbox.handle(ORDER_EMAIL, (payload) => this.deliver(payload as unknown as OrderEmailRow));
  }

  /** A row for each email, in the change's transaction. Returns their ids for `send`. */
  async write(writer: OutboxWriter, orderId: string, mails: readonly OrderMail[]): Promise<string[]> {
    const ids: string[] = [];
    for (const mail of mails) ids.push(await this.outbox.write(writer, ORDER_EMAIL, { orderId, mail, key: randomUUID() } satisfies OrderEmailRow as unknown as Record<string, unknown>));
    return ids;
  }

  /** Sends the rows once their transaction committed. Never throws. */
  send(ids: readonly string[]): Promise<void> {
    return this.outbox.send(ids);
  }

  private async deliver(row: OrderEmailRow): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: row.orderId },
      select: {
        id: true, reference: true, status: true, paymentMethod: true, paymentStatus: true, language: true, currency: true, total: true, shopperName: true, shopperEmail: true, trackingToken: true, courier: true, trackingNumber: true,
        lines: { orderBy: { position: "asc" }, select: { title: true, quantity: true, lineTotal: true } },
        store: { select: { id: true, slug: true, defaultLanguage: true, workspaceId: true, workspace: { select: { accountId: true } } } },
      },
    });
    // An order deleted with its store has no one left to tell.
    if (!order) return;
    const store = order.store;
    const brief = await this.briefs.get(store.workspaceId);
    const owner = await this.prisma.accountMember.findFirst({ where: { accountId: store.workspace.accountId, role: "owner" }, select: { user: { select: { email: true, name: true, locale: true } } } });
    const storeDefault = language(store.defaultLanguage);
    const write = (reader: Language) => {
      const money = (amount: number) => formatMoney(amount, order.currency, minorUnits(order.currency), reader, STORE_COUNTRY);
      return {
        lines: order.lines.map((line) => ({ title: textIn(line.title as { en: string; ar: string }, reader, storeDefault), quantity: line.quantity, total: money(line.lineTotal) })),
        total: money(order.total),
      };
    };

    if (row.mail === "new") {
      if (!owner) return;
      const reader = language(owner.user.locale);
      const link = `${this.config.get("DASHBOARD_URL")}/w/${store.workspaceId}/orders/${order.id}`;
      const params: StoreOrderMail & { name: string } = { name: owner.user.name, store: brief.brandName, reference: order.reference, shopper: order.shopperName, link, ...write(reader) };
      await this.notifications.send({ template: "store_order_new", to: owner.user.email, locale: reader, params }, `order-${row.key}`);
      return;
    }

    const reader = language(order.language);
    const base = await this.addresses.urlOf(store);
    // The order's page is on the store's own host. With no address or no secret (an order from before links were kept), the email goes without a link.
    const link = base && order.trackingToken ? `${base}${orderPageAddress(reader, storeDefault, order.reference, order.trackingToken)}` : "";
    const params: StoreOrderMail = { store: brief.brandName, reference: order.reference, shopper: order.shopperName, link, ...write(reader) };
    // A reply goes to the email the business gave to be reached on (business-details.md), else to its owner as before.
    const sender = { name: brief.brandName, replyTo: (await this.details.public(store.workspaceId)).email ?? owner?.user.email ?? null };
    const message = this.shopperMessage(row.mail, order, params);
    // An order typed in for a shopper who gave no email.
    if (!message || !order.shopperEmail) return;
    await this.notifications.send({ ...message, to: order.shopperEmail, locale: reader, sender } as EmailMessage, `order-${row.key}`);
    this.logger.info({ event: CommerceEvent.orderEmailQueued, orderId: order.id, mail: row.mail }, "Order email queued");
  }

  private shopperMessage(mail: OrderMail, order: { status: string; paymentMethod: string; paymentStatus: string; courier: string | null; trackingNumber: string | null }, params: StoreOrderMail): Pick<EmailMessage, "template" | "params"> | null {
    switch (mail) {
      case "received":
        return { template: "store_order_received", params };
      case "approved":
        return { template: "store_order_approved", params };
      case "shipped":
        return { template: "store_order_shipped", params: { ...params, courier: order.courier, trackingNumber: order.trackingNumber } };
      case "delivered":
        return { template: "store_order_delivered", params };
      case "changed":
        return { template: "store_order_changed", params };
      case "ended":
        if (order.status === "cancelled" || order.status === "declined" || order.status === "refused_at_delivery" || order.status === "returned") return { template: "store_order_ended", params: { ...params, how: order.status, refund: order.paymentMethod === "online" && order.paymentStatus === "paid" } };
        return null;
      default:
        return null;
    }
  }
}

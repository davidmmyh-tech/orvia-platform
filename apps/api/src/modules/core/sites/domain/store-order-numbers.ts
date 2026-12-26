import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { BusinessDetails } from "@/modules/core/brief/brief.module";

/**
 * The number a store takes orders on, on WhatsApp (docs/features/commerce/checkout.md, Order on
 * WhatsApp): the one answer, for the checkout, an order's page, a custom page's chat block and
 * what the team puts on a piece. The store keeps its own number as its own setting
 * (`stores.order_chat_phone`); while that is empty the number is the business's WhatsApp
 * (docs/features/business-details.md), read each time and never copied.
 */
@Injectable()
export class StoreOrderNumbers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly details: BusinessDetails,
  ) {}

  /** The store's own number and the one it falls back to, apart: what its settings page shows. */
  async parts(store: { storeId: string } | { workspaceId: string }): Promise<{ own: string | null; fromBusiness: string | null }> {
    const row = await this.prisma.store.findUnique({ where: "storeId" in store ? { id: store.storeId } : { workspaceId: store.workspaceId }, select: { workspaceId: true, orderChatPhone: true } });
    if (!row) return { own: null, fromBusiness: null };
    return { own: row.orderChatPhone, fromBusiness: row.orderChatPhone ? null : (await this.details.public(row.workspaceId)).whatsapp };
  }

  /** The number a store takes orders on: its own when it set one, else the business's WhatsApp number. Null: neither. */
  async of(store: { storeId: string } | { workspaceId: string }): Promise<string | null> {
    const { own, fromBusiness } = await this.parts(store);
    return own ?? fromBusiness;
  }
}

import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { RealtimeLog, RealtimeTickets, roomOf, TICKET_SECONDS, type RealtimeTicketDto } from "@/modules/core/realtime/realtime.module";
import type { StoreScope } from "@/modules/core/sites/sites.module";

/**
 * A shopper's ticket for the live connection (docs/features/realtime.md): one room, their chat's,
 * so their browser hears of the merchant's answers and of nothing else.
 */
@Injectable()
export class ShopperChatTickets {
  constructor(
    private readonly tickets: RealtimeTickets,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ShopperChatTickets.name);
  }

  async issue(scope: StoreScope, chatId: string): Promise<RealtimeTicketDto> {
    const ticket = await this.tickets.issue({ kind: "shopper", storeId: scope.storeId, chatId, rooms: [roomOf.chat(chatId)] });
    this.logger.debug({ event: RealtimeLog.ticketIssued, storeId: scope.storeId, chatId }, "Live connection ticket issued for a chat");
    return { ticket, expiresInSeconds: TICKET_SECONDS };
  }
}

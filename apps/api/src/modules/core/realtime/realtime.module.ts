import { Module } from "@nestjs/common";
import { Realtime } from "./domain/realtime";
import { RealtimeGateway } from "./domain/realtime.gateway";
import { RealtimeTickets } from "./domain/realtime-tickets";

/** Public surface for other modules (they import only this file). */
export { Realtime } from "./domain/realtime";
export { RealtimeTickets, TICKET_SECONDS, type TicketHolder } from "./domain/realtime-tickets";
export { RealtimeEvent, RealtimeLog, roomOf } from "./domain/realtime.events";
export { RealtimeTicketDto } from "./domain/realtime.dto";

/** The live connection (docs/features/realtime.md): its tickets, its sockets and what it says. */
@Module({
  providers: [RealtimeTickets, RealtimeGateway, Realtime],
  exports: [RealtimeTickets, Realtime],
})
export class RealtimeModule {}

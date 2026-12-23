import { Module } from "@nestjs/common";
import { RealtimeModule } from "@/modules/core/realtime/realtime.module";
import { RealtimeTicketController } from "./features/ticket/ticket.controller";
import { RealtimeTicketService } from "./features/ticket/ticket.service";

/** The dashboard's way into the live connection (docs/features/realtime.md). */
@Module({
  imports: [RealtimeModule],
  controllers: [RealtimeTicketController],
  providers: [RealtimeTicketService],
})
export class CustomerRealtimeModule {}

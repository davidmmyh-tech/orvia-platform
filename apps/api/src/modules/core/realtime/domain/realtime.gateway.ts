import { WebSocketGateway, WebSocketServer, type OnGatewayConnection } from "@nestjs/websockets";
import { PinoLogger } from "nestjs-pino";
import type { Server, Socket } from "socket.io";
import { RealtimeLog } from "./realtime.events";
import { RealtimeTickets } from "./realtime-tickets";

/** A socket is closed after this long and opens again with a new ticket, so lost access takes effect. */
export const SOCKET_MINUTES = 15;

/**
 * The live connection's sockets (docs/features/realtime.md). One is let in only with a ticket, and
 * joins the rooms the ticket names, then hears `ready`; it sends nothing the API reads. The path and the origins are
 * the adapter's (`infra/realtime/realtime-adapter.ts`).
 */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer() server?: Server;

  constructor(
    private readonly tickets: RealtimeTickets,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RealtimeGateway.name);
  }

  async handleConnection(socket: Socket): Promise<void> {
    const holder = await this.tickets.redeem((socket.handshake.auth as { ticket?: unknown } | undefined)?.ticket).catch(() => null);
    if (!holder) {
      this.logger.debug({ event: RealtimeLog.refused }, "Live connection refused: no valid ticket");
      socket.emit("refused");
      socket.disconnect(true);
      return;
    }
    await socket.join(holder.rooms);
    // In its rooms now: the page reads again what it shows, so nothing said while it was away is missed.
    socket.emit("ready");
    const timer = setTimeout(() => socket.disconnect(true), SOCKET_MINUTES * 60_000);
    socket.once("disconnect", () => clearTimeout(timer));
  }
}

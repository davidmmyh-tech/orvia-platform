import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { PrismaService } from "@/infra/database/prisma.service";
import { openWorkspaces } from "@/modules/core/auth/auth.module";
import { RealtimeLog, RealtimeTickets, roomOf, TICKET_SECONDS } from "@/modules/core/realtime/realtime.module";
import type { RealtimeTicketDto } from "@/modules/core/realtime/realtime.module";

/**
 * A signed-in person's ticket for the live connection (docs/features/realtime.md): their own room
 * and one per workspace they can open and use at this moment, so lost access ends with the socket.
 */
@Injectable()
export class RealtimeTicketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: RealtimeTickets,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RealtimeTicketService.name);
  }

  async issue(userId: string): Promise<RealtimeTicketDto> {
    const workspaces = await openWorkspaces(this.prisma, userId);
    const ticket = await this.tickets.issue({ kind: "user", userId, rooms: [roomOf.user(userId), ...workspaces.map((w) => roomOf.workspace(w.id))] });
    this.logger.debug({ event: RealtimeLog.ticketIssued, userId, workspaces: workspaces.length }, "Live connection ticket issued");
    return { ticket, expiresInSeconds: TICKET_SECONDS };
  }
}

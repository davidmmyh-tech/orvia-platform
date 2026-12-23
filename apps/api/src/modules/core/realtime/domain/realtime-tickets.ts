import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { REDIS } from "@/infra/redis/redis.module";

/** How long a ticket can be used, once (docs/features/realtime.md). */
export const TICKET_SECONDS = 60;

/** Who holds a ticket, and the rooms it may join: decided when it is made, never asked by the browser. */
export type TicketHolder = { kind: "user"; userId: string; rooms: string[] } | { kind: "shopper"; storeId: string; chatId: string; rooms: string[] } | { kind: "staff"; staffId: string; rooms: string[] };

const keyOf = (ticket: string) => `realtime:ticket:${createHash("sha256").update(ticket).digest("hex")}`;

/**
 * The live connection's tickets (docs/features/realtime.md): a random value the API keeps (by its
 * hash) in Redis for 60 seconds, read and deleted at once when a socket shows it, so it opens one
 * connection. Shared by every copy of the API.
 */
@Injectable()
export class RealtimeTickets {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async issue(holder: TicketHolder): Promise<string> {
    const ticket = randomBytes(32).toString("base64url");
    await this.redis.set(keyOf(ticket), JSON.stringify(holder), "EX", TICKET_SECONDS);
    return ticket;
  }

  /** The holder, once; null for a ticket that is wrong, used or too old. */
  async redeem(ticket: unknown): Promise<TicketHolder | null> {
    if (typeof ticket !== "string" || ticket.length === 0 || ticket.length > 128) return null;
    const kept = await this.redis.getdel(keyOf(ticket));
    return kept ? (JSON.parse(kept) as TicketHolder) : null;
  }
}

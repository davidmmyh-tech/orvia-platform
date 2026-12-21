import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { Outbox, type OutboxWriter } from "@/modules/core/outbox/outbox.module";
import { SitesCache } from "./sites-cache";
import { StorePictureRequests } from "./store-picture-requests";

export const STORE_CHANGED = "store.changed";

interface StoreChanged {
  storeId: string;
  /** Every address the change touched (the old one and the new one when it moved). */
  slugs: string[];
  /** Own hostnames the change touched: one just connected, or let go. Absent in a row from before own domains. */
  hosts?: string[];
  /** Whether the store's picture copies may have to follow. */
  pictures: boolean;
}

/**
 * What a change to a store owes the sites app (docs/features/outbox.md): to forget the store's
 * kept pages and what its addresses lead to, and to bring its public picture copies in line.
 * Written in the change's own transaction and sent right after it commits, so a crash between the
 * two loses nothing; a send that fails is tried again by the worker and shown to staff when it
 * keeps failing. Both halves accept a repeat.
 */
@Injectable()
export class StoreChanges implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: Outbox,
    private readonly cache: SitesCache,
    private readonly pictureRequests: StorePictureRequests,
  ) {}

  onModuleInit(): void {
    this.outbox.handle(STORE_CHANGED, (payload) => this.deliver(payload as unknown as StoreChanged));
  }

  /** A row in the change's transaction (or the client, for a change that has none). Returns its id for `send`. */
  write(writer: OutboxWriter, storeId: string, change: { slugs: ReadonlyArray<string | null>; hosts?: readonly string[]; pictures?: boolean }): Promise<string> {
    const slugs = [...new Set(change.slugs.filter((slug): slug is string => slug !== null))];
    return this.outbox.write(writer, STORE_CHANGED, { storeId, slugs, hosts: [...(change.hosts ?? [])], pictures: change.pictures ?? false } satisfies StoreChanged as unknown as Record<string, unknown>);
  }

  /** Sends the rows now that their transaction committed. Never throws. */
  send(ids: ReadonlyArray<string | null>): Promise<void> {
    return this.outbox.send(ids.filter((id): id is string => id !== null));
  }

  private async deliver(change: StoreChanged): Promise<void> {
    // Whatever changed about a store changed at its own domain too.
    const own = await this.prisma.storeDomain.findUnique({ where: { storeId: change.storeId }, select: { hostname: true } });
    await this.cache.clear(change.storeId, change.slugs, [...new Set([...(change.hosts ?? []), ...(own ? [own.hostname] : [])])]);
    if (change.pictures) await this.pictureRequests.queue(change.storeId);
  }
}

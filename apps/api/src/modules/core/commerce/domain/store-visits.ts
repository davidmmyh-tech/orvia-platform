import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { CommerceEvent } from "./commerce.events";
import { dayOf, type Span, storeTimeZone, VISIT_PAGES, type VisitPage } from "./sales-rules";
import { STORE_COUNTRY } from "./catalog-rules";
import { type Source, sourceName, TrackedLinks } from "./tracked-links";

const PREFIX = "visits:";
const ROLLING = "visits-rolling:";
/** Counters wait at most this long for the worker; expiry only cleans up after one that never came. */
const KEEP_SECONDS = 3 * 24 * 3600;

/** The UTC hour a time falls in, as the counters name it: `2027-03-01T09`. */
const hourOf = (at: Date): string => at.toISOString().slice(0, 13);
const hourStart = (hour: string): Date => new Date(`${hour}:00:00.000Z`);

/** What is counted per source, as the counters and `StoreSourceDay` name it. */
const SOURCE_COUNTS = ["visits", "productViews", "cartAdds", "checkouts"] as const;
type SourceCount = (typeof SOURCE_COUNTS)[number];
export type SourceCounts = Record<SourceCount, number>;
const SOURCE_FIELD = new RegExp(`^src:([a-z0-9-]+):(${SOURCE_COUNTS.join("|")})$`);
const sourceField = (source: Source, count: SourceCount): string => `src:${sourceName(source)}:${count}`;

export interface Visits {
  visits: number;
  views: number;
  landings: Partial<Record<VisitPage, number>>;
  /** Visits by the store's day. */
  byDay: Map<string, number>;
}

const add = (into: Record<string, number>, from: Record<string, number>) => {
  for (const [key, value] of Object.entries(from)) into[key] = (into[key] ?? 0) + value;
};

/**
 * A store's visits (docs/features/commerce/sales.md), with nothing about a person: no
 * address, no id. The sites app says, for each page it draws, which kind of page it was and whether
 * the visitor came from outside the store (a visit). The counts go into hashes per store and UTC
 * hour in the Redis that never evicts, with bounded fields; the worker rolls each finished hour into
 * the store's day in Postgres. What is not rolled up yet is read from Redis. Beside them, the same
 * way: what visitors from each source did (docs/features/commerce/tracked-links.md).
 */
@Injectable()
export class StoreVisits {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly links: TrackedLinks,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreVisits.name);
  }

  async count(storeId: string, page: VisitPage, entry: boolean, touch?: string): Promise<void> {
    const key = this.keyNow(storeId);
    const source = await this.links.source(storeId, touch);
    const multi = this.redis.multi().hincrby(key, "views", 1);
    if (entry) multi.hincrby(key, "visits", 1).hincrby(key, `land:${page}`, 1).hincrby(key, sourceField(source, "visits"), 1);
    if (page === "product") multi.hincrby(key, sourceField(source, "productViews"), 1);
    if (page === "checkout") multi.hincrby(key, sourceField(source, "checkouts"), 1);
    await multi.expire(key, KEEP_SECONDS).exec();
  }

  /** Something was put in a cart. Never throws: a lost count is not worth a shopper's cart. */
  async countCartAdd(storeId: string, touch?: string): Promise<void> {
    try {
      const key = this.keyNow(storeId);
      await this.redis.multi().hincrby(key, sourceField(await this.links.source(storeId, touch), "cartAdds"), 1).expire(key, KEEP_SECONDS).exec();
    } catch (error) {
      this.logger.warn({ event: CommerceEvent.visitCountFailed, storeId, err: error }, "A cart add was not counted");
    }
  }

  /** The worker's round: every finished hour goes into its store's day. Returns how many hours it rolled up. */
  async rollUp(): Promise<number> {
    const current = hourOf(this.clock.now());
    const zones = new Map<string, string>();
    let rolled = 0;
    // An hour a round took and did not finish is finished first.
    for (const key of await this.keys(`${ROLLING}*`)) rolled += await this.rollKey(key, zones);
    for (const key of await this.keys(`${PREFIX}*`)) {
      const hour = key.slice(key.lastIndexOf(":") + 1);
      if (hour >= current) continue;
      const rolling = `${ROLLING}${key.slice(PREFIX.length)}`;
      // Renamed first, so a count that comes late for this hour starts a new key instead of being lost.
      if ((await this.redis.renamenx(key, rolling).catch(() => 0)) !== 1) continue;
      rolled += await this.rollKey(rolling, zones);
    }
    if (rolled > 0) this.logger.info({ event: CommerceEvent.visitsRolledUp, hours: rolled }, "Store visits rolled up");
    return rolled;
  }

  /** The visits in a span of the store's days: the days rolled up, and the hours not rolled up yet. */
  async read(storeId: string, span: Span, zone: string): Promise<Visits> {
    const result: Visits = { visits: 0, views: 0, landings: {}, byDay: new Map() };
    const days = await this.prisma.storeVisitDay.findMany({ where: { storeId, day: { gte: new Date(`${span.first}T00:00:00Z`), lte: new Date(`${span.last}T00:00:00Z`) } }, select: { day: true, visits: true, views: true, landings: true } });
    for (const day of days) {
      result.visits += day.visits;
      result.views += day.views;
      add(result.landings, day.landings as Record<string, number>);
      const name = day.day.toISOString().slice(0, 10);
      result.byDay.set(name, (result.byDay.get(name) ?? 0) + day.visits);
    }
    for (const { start, counts: kept } of await this.hoursIn(storeId, span)) {
      const counts = this.countsOf(kept);
      result.visits += counts.visits;
      result.views += counts.views;
      add(result.landings, counts.landings);
      const name = dayOf(start, zone);
      result.byDay.set(name, (result.byDay.get(name) ?? 0) + counts.visits);
    }
    return result;
  }

  /** What each source's visitors did in a span of the store's days, read the same way. By `direct`, `search` or a link's id. */
  async bySource(storeId: string, span: Span): Promise<Map<string, SourceCounts>> {
    const result = new Map<string, SourceCounts>();
    const more = (source: string, counts: SourceCounts) => {
      const kept = result.get(source);
      result.set(source, kept ? { visits: kept.visits + counts.visits, productViews: kept.productViews + counts.productViews, cartAdds: kept.cartAdds + counts.cartAdds, checkouts: kept.checkouts + counts.checkouts } : counts);
    };
    const days = await this.prisma.storeSourceDay.groupBy({ by: ["source"], where: { storeId, day: { gte: new Date(`${span.first}T00:00:00Z`), lte: new Date(`${span.last}T00:00:00Z`) } }, _sum: { visits: true, productViews: true, cartAdds: true, checkouts: true } });
    for (const { source, _sum } of days) more(source, { visits: _sum.visits ?? 0, productViews: _sum.productViews ?? 0, cartAdds: _sum.cartAdds ?? 0, checkouts: _sum.checkouts ?? 0 });
    for (const { counts } of await this.hoursIn(storeId, span)) for (const [source, each] of this.countsOf(counts).sources) more(source, each);
    return result;
  }

  /** The hours of a span not rolled up yet. */
  private async hoursIn(storeId: string, span: Span): Promise<Array<{ start: Date; counts: Record<string, string> }>> {
    const hours: Array<{ start: Date; counts: Record<string, string> }> = [];
    for (const key of [...(await this.keys(`${PREFIX}${storeId}:*`)), ...(await this.keys(`${ROLLING}${storeId}:*`))]) {
      const start = hourStart(key.slice(key.lastIndexOf(":") + 1));
      if (start >= span.from && start < span.to) hours.push({ start, counts: await this.redis.hgetall(key) });
    }
    return hours;
  }

  private async rollKey(key: string, zones: Map<string, string>): Promise<number> {
    const [storeId, hour] = key.slice(ROLLING.length).split(":");
    if (!storeId || !hour) return 0;
    const counts = this.countsOf(await this.redis.hgetall(key));
    let zone = zones.get(storeId);
    if (!zone) {
      const store = await this.prisma.store.findUnique({ where: { id: storeId }, select: { id: true } });
      // A store deleted since has nowhere to keep its hour.
      if (!store) {
        await this.redis.del(key);
        return 0;
      }
      zone = storeTimeZone(STORE_COUNTRY);
      zones.set(storeId, zone);
    }
    const day = new Date(`${dayOf(hourStart(hour), zone)}T00:00:00Z`);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`INSERT INTO store_visit_days (id, store_id, day, visits, views, landings) VALUES (gen_random_uuid(), ${storeId}::uuid, ${day}::date, 0, 0, '{}') ON CONFLICT (store_id, day) DO NOTHING`;
      const row = await tx.$queryRaw<{ id: string; landings: Record<string, number> }[]>`SELECT id, landings FROM store_visit_days WHERE store_id = ${storeId}::uuid AND day = ${day}::date FOR UPDATE`;
      const landings = { ...(row[0]?.landings ?? {}) };
      add(landings, counts.landings);
      await tx.storeVisitDay.update({ where: { id: row[0]!.id }, data: { visits: { increment: counts.visits }, views: { increment: counts.views }, landings } });
      for (const [source, more] of counts.sources)
        await tx.$executeRaw`INSERT INTO store_source_days AS kept (id, store_id, day, source, visits, product_views, cart_adds, checkouts)
          VALUES (gen_random_uuid(), ${storeId}::uuid, ${day}::date, ${source}, ${more.visits}, ${more.productViews}, ${more.cartAdds}, ${more.checkouts})
          ON CONFLICT (store_id, day, source) DO UPDATE SET visits = kept.visits + EXCLUDED.visits, product_views = kept.product_views + EXCLUDED.product_views, cart_adds = kept.cart_adds + EXCLUDED.cart_adds, checkouts = kept.checkouts + EXCLUDED.checkouts`;
    });
    await this.redis.del(key);
    return 1;
  }

  /** A counter hash, read: only the fields it may have, as numbers. */
  private countsOf(hash: Record<string, string>): { visits: number; views: number; landings: Record<string, number>; sources: Map<string, SourceCounts> } {
    const number = (value: string | undefined) => Math.max(0, Number.parseInt(value ?? "0", 10) || 0);
    const landings: Record<string, number> = {};
    for (const page of VISIT_PAGES) {
      const value = number(hash[`land:${page}`]);
      if (value > 0) landings[page] = value;
    }
    const sources = new Map<string, SourceCounts>();
    for (const [field, value] of Object.entries(hash)) {
      const [, source, count] = SOURCE_FIELD.exec(field) ?? [];
      if (!source || !count) continue;
      const counts = sources.get(source) ?? { visits: 0, productViews: 0, cartAdds: 0, checkouts: 0 };
      counts[count as SourceCount] = number(value);
      sources.set(source, counts);
    }
    return { visits: number(hash.visits), views: number(hash.views), landings, sources };
  }

  private keyNow(storeId: string): string {
    return `${PREFIX}${storeId}:${hourOf(this.clock.now())}`;
  }

  private async keys(pattern: string): Promise<string[]> {
    const found: string[] = [];
    let cursor = "0";
    do {
      const [next, keys] = await this.redis.scan(cursor, "MATCH", pattern, "COUNT", 500);
      found.push(...keys);
      cursor = next;
    } while (cursor !== "0");
    return found;
  }
}

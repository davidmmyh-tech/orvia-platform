import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { REDIS } from "@/infra/redis/redis.module";
import { CommerceEvent } from "./commerce.events";
import { dayOf, type Span, storeTimeZone, VISIT_PAGES, type VisitPage } from "./sales-rules";
import { STORE_COUNTRY } from "./catalog-rules";

const PREFIX = "visits:";
const ROLLING = "visits-rolling:";
/** Counters wait at most this long for the worker; expiry only cleans up after one that never came. */
const KEEP_SECONDS = 3 * 24 * 3600;

/** The UTC hour a time falls in, as the counters name it: `2027-03-01T09`. */
const hourOf = (at: Date): string => at.toISOString().slice(0, 13);
const hourStart = (hour: string): Date => new Date(`${hour}:00:00.000Z`);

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
 * A store's visits (docs/features/commerce/sales.md), with nothing about a person: no cookie, no
 * address, no id. The sites app says, for each page it draws, which kind of page it was and whether
 * the visitor came from outside the store (a visit). The counts go into hashes per store and UTC
 * hour in the Redis that never evicts, with bounded fields; the worker rolls each finished hour into
 * the store's day in Postgres. What is not rolled up yet is read from Redis.
 */
@Injectable()
export class StoreVisits {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreVisits.name);
  }

  async count(storeId: string, page: VisitPage, entry: boolean): Promise<void> {
    const key = `${PREFIX}${storeId}:${hourOf(this.clock.now())}`;
    const multi = this.redis.multi().hincrby(key, "views", 1);
    if (entry) multi.hincrby(key, "visits", 1).hincrby(key, `land:${page}`, 1);
    await multi.expire(key, KEEP_SECONDS).exec();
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
    for (const key of [...(await this.keys(`${PREFIX}${storeId}:*`)), ...(await this.keys(`${ROLLING}${storeId}:*`))]) {
      const start = hourStart(key.slice(key.lastIndexOf(":") + 1));
      if (start < span.from || start >= span.to) continue;
      const counts = this.countsOf(await this.redis.hgetall(key));
      result.visits += counts.visits;
      result.views += counts.views;
      add(result.landings, counts.landings);
      const name = dayOf(start, zone);
      result.byDay.set(name, (result.byDay.get(name) ?? 0) + counts.visits);
    }
    return result;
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
    });
    await this.redis.del(key);
    return 1;
  }

  /** A counter hash, read: only the fields it may have, as numbers. */
  private countsOf(hash: Record<string, string>): { visits: number; views: number; landings: Record<string, number> } {
    const number = (value: string | undefined) => Math.max(0, Number.parseInt(value ?? "0", 10) || 0);
    const landings: Record<string, number> = {};
    for (const page of VISIT_PAGES) {
      const value = number(hash[`land:${page}`]);
      if (value > 0) landings[page] = value;
    }
    return { visits: number(hash.visits), views: number(hash.views), landings };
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

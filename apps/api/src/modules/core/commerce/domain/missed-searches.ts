import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { CACHE_REDIS } from "@/infra/redis/redis.module";
import { STORE_COUNTRY } from "./catalog-rules";
import { countedWords, MISSED_SEARCH_MIN, MISSED_SEARCHES_SHOWN, MISSED_WORDS_A_DAY, SAME_SEARCH_SECONDS } from "./missed-search-rules";
import type { SalesMissedSearchDto } from "./sales.dto";
import { dayOf, type Span, storeTimeZone } from "./sales-rules";

/**
 * What a store's shoppers searched for and did not find (docs/features/commerce/sales.md): the
 * words and how many times a day, never who. Words that may name a person are not counted at all.
 */
@Injectable()
export class MissedSearches {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_REDIS) private readonly cache: Redis,
    private readonly clock: Clock,
  ) {}

  /** `visitor` only keeps the same person's same words from counting twice within the hour: a hash that expires, kept nowhere else. */
  async count(storeId: string, typed: string, visitor: string | null): Promise<void> {
    const words = countedWords(typed);
    if (words === null) return;
    if (visitor !== null) {
      const once = `searched:${storeId}:${createHash("sha256").update(`${visitor}\n${words}`).digest("base64url")}`;
      if ((await this.cache.set(once, "1", "EX", SAME_SEARCH_SECONDS, "NX")) === null) return;
    }
    const day = new Date(`${dayOf(this.clock.now(), storeTimeZone(STORE_COUNTRY))}T00:00:00Z`);
    await this.prisma.$executeRaw`
      INSERT INTO store_missed_searches AS kept (id, store_id, day, words, times)
      SELECT gen_random_uuid(), ${storeId}::uuid, ${day}::date, ${words}, 1
      WHERE EXISTS (SELECT 1 FROM store_missed_searches WHERE store_id = ${storeId}::uuid AND day = ${day}::date AND words = ${words})
        OR (SELECT count(*) FROM store_missed_searches WHERE store_id = ${storeId}::uuid AND day = ${day}::date) < ${MISSED_WORDS_A_DAY}
      ON CONFLICT (store_id, day, words) DO UPDATE SET times = kept.times + 1`;
  }

  /** The words searched several times in the period, the most first. */
  async read(storeId: string, span: Pick<Span, "first" | "last">): Promise<SalesMissedSearchDto[]> {
    const rows = await this.prisma.storeMissedSearch.groupBy({
      by: ["words"],
      where: { storeId, day: { gte: new Date(`${span.first}T00:00:00Z`), lte: new Date(`${span.last}T00:00:00Z`) } },
      _sum: { times: true },
      having: { times: { _sum: { gte: MISSED_SEARCH_MIN } } },
      orderBy: [{ _sum: { times: "desc" } }, { words: "asc" }],
      take: MISSED_SEARCHES_SHOWN,
    });
    return rows.map((row) => ({ words: row.words, times: row._sum.times ?? 0 }));
  }
}

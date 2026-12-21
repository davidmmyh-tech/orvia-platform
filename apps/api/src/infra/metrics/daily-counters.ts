import { Global, Inject, Injectable, Module } from "@nestjs/common";
import type { Redis } from "ioredis";
import { Clock } from "@/infra/clock/clock";
import { REDIS } from "@/infra/redis/redis.module";

/**
 * Daily counts the admin shows (admin-views-bounces-and-recovery.md, Admin controls), for facts no
 * table keeps: failed sign-ins, emails sent. Kept 31 days in Redis; a lost count only dims a chart.
 */
export const DAILY_COUNTERS = [
  "signups_requested",
  "signups_verified",
  "sign_in_failed",
  "sign_in_blocked",
  "emails_sent",
  "emails_failed",
  "emails_suppressed",
  "purge_failed",
  // Trial and limits (billing/trial-and-limits.md): adding refused by a plan limit, or for having no plan.
  "limit_refused_users",
  "limit_refused_workspaces",
  "limit_refused_storage",
  "plan_required_refused",
  // Add-ons and AI credits (billing/add-ons-and-credits.md): credits spent, and AI work refused at 0.
  "credits_spent",
  "credits_refused",
  // The brief shortcut (workspace-brief.md): drafts that gave something to check, and drafts that gave nothing usable.
  "brief_drafts_used",
  "brief_drafts_failed",
  // The fill action (sites/fill.md): runs that wrote a store's texts, and runs that wrote nothing.
  "site_fills_used",
  "site_fills_failed",
  // The Web designer's custom pages (sites/custom-pages.md): runs that wrote a page, and runs that wrote none.
  "page_runs_done",
  "page_runs_failed",
  // The Store manager (commerce/store-manager.md): runs that made a draft, and runs that made none.
  "product_drafts_made",
  "product_drafts_failed",
  // Files (files-and-storage.md): uploads stored, uploads that failed or never finished, and deleted files' blobs that could not be removed.
  "uploads_done",
  "uploads_failed",
  "blob_deletes_failed",
  // Social analytics (social-analytics.md): reads of a channel that worked and that failed, and pictures copied from channels or left out.
  "analytics_reads_done",
  "analytics_reads_failed",
  "channel_pictures_stored",
  "channel_pictures_refused",
  // The outbox (outbox.md): sends that failed and will be tried again, and rows that stopped being tried.
  "outbox_send_failed",
  "outbox_gave_up",
] as const;

export type DailyCounter = (typeof DAILY_COUNTERS)[number];

/** Moments the admin shows, such as the purge job's last run. */
export type LastRun = "purge_ran" | "renewals_ran" | "reconcile_ran";

const KEEP_S = 31 * 24 * 60 * 60;
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class DailyCounters {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  /** Counting never fails the work being counted. */
  async add(counter: DailyCounter, by = 1): Promise<void> {
    if (by <= 0) return;
    const key = `daily:${counter}:${dayOf(this.clock.now())}`;
    await this.redis.multi().incrby(key, by).expire(key, KEEP_S).exec().catch(() => undefined);
  }

  async markRun(name: LastRun): Promise<void> {
    await this.redis.set(`last-run:${name}`, this.clock.now().toISOString(), "EX", KEEP_S).catch(() => undefined);
  }

  async lastRun(name: LastRun): Promise<string | null> {
    return this.redis.get(`last-run:${name}`);
  }

  /** Each counter's value per day, oldest day first, for the last `days` days (today included). */
  async read(days: number): Promise<{ days: string[]; series: Record<DailyCounter, number[]> }> {
    const today = this.clock.now().getTime();
    const list = Array.from({ length: days }, (_, index) => dayOf(new Date(today - (days - 1 - index) * 86_400_000)));
    const keys = DAILY_COUNTERS.flatMap((counter) => list.map((day) => `daily:${counter}:${day}`));
    const values = await this.redis.mget(keys);
    const series = Object.fromEntries(DAILY_COUNTERS.map((counter, c) => [counter, list.map((_, d) => Number(values[c * days + d] ?? 0))])) as Record<DailyCounter, number[]>;
    return { days: list, series };
  }
}

@Global()
@Module({ providers: [DailyCounters], exports: [DailyCounters] })
export class DailyCountersModule {}

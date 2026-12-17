import type { Channel, Period, Scope } from "./analytics.service";

/**
 * What the analytics page keeps in its address (social-analytics.md, Routes), so a view can be
 * shared and survives a reload: the tab, the period or the two days, and the channel. Pure. Which
 * days a period covers is the API's to say (it answers them); nothing is worked out here.
 */

export const TABS = ["overview", "posts", "audience", "campaigns"] as const;
export type Tab = (typeof TABS)[number];
/** In the order they are offered. Fails to compile when the API's list changes. */
export const PERIODS = Object.keys({ today: true, "7d": true, "14d": true, "30d": true, "90d": true } satisfies Record<Period, true>) as Period[];
export const CHANNELS = Object.keys({ instagram: true, facebook: true, tiktok: true, linkedin: true } satisfies Record<Channel, true>) as Channel[];

export type AnalyticsSearch = { tab?: Tab; period?: Period; from?: string; to?: string; channel?: Channel };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined => (list as readonly unknown[]).includes(value) ? (value as T) : undefined;
const day = (value: unknown): string | undefined => (typeof value === "string" && DAY.test(value) ? value : undefined);

/** The address's search, with anything that is not ours dropped. Two days win over a named period. */
export function readSearch(search: Record<string, unknown>): AnalyticsSearch {
  const [from, to] = [day(search.from), day(search.to)];
  const custom = from !== undefined && to !== undefined;
  return {
    tab: oneOf(TABS, search.tab),
    ...(custom ? { from, to } : { period: oneOf(PERIODS, search.period) }),
    channel: oneOf(CHANNELS, search.channel),
  };
}

/** What the API is asked for. No period named: the API's own default. */
export const scopeOf = (search: AnalyticsSearch): Scope => ({
  ...(search.from && search.to ? { from: search.from, to: search.to } : search.period ? { period: search.period } : {}),
  ...(search.channel ? { channel: search.channel } : {}),
});

/** The period the address means, for the control that chooses it. The API counts 30 days when none is named. */
export const chosenPeriod = (search: AnalyticsSearch): Period | "custom" => (search.from && search.to ? "custom" : (search.period ?? "30d"));

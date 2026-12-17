import { SOCIAL_METRICS, type SocialChannel, type SocialDay, type SocialMetrics } from "@/infra/providers/social/social.port";
import { dateOf, DAY_MS, dayOf, daysBefore } from "./analytics-rules";

/**
 * How the numbers of social analytics are worked out from what was read
 * (docs/features/social-analytics.md, What is counted): engagements, the engagement rate and its
 * base, sums that keep "not given" apart from 0, the change against the period before, and what a
 * period is. No database and no clock of its own: every answer the apps show comes through here,
 * so a number means the same thing on every page.
 */

/** The periods the page offers by name; any two days up to RANGE_MAX_DAYS apart can be asked for instead. */
export const ANALYTICS_PERIODS = ["today", "7d", "14d", "30d", "90d"] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];
export const DEFAULT_PERIOD: AnalyticsPeriod = "30d";
export const RANGE_MAX_DAYS = 366;
const PERIOD_DAYS: Record<AnalyticsPeriod, number> = { today: 1, "7d": 7, "14d": 14, "30d": 30, "90d": 90 };

/** The days asked about (both ends included), and the days of the same length just before them. */
export interface AnalyticsRange {
  from: SocialDay;
  to: SocialDay;
  previousFrom: SocialDay;
  previousTo: SocialDay;
  days: number;
}

const isDay = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dateOf(value).getTime()) && dayOf(dateOf(value)) === value;

/** The range a request means. Null: the two days are not days, are the wrong way round, or are too far apart. */
export function rangeOf(now: Date, asked: { period?: AnalyticsPeriod; from?: string; to?: string }): AnalyticsRange | null {
  let from: SocialDay;
  let to: SocialDay;
  if (asked.from !== undefined || asked.to !== undefined) {
    if (!asked.from || !asked.to || !isDay(asked.from) || !isDay(asked.to)) return null;
    [from, to] = [asked.from, asked.to];
  } else {
    to = dayOf(now);
    from = daysBefore(now, PERIOD_DAYS[asked.period ?? DEFAULT_PERIOD] - 1);
  }
  const days = Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / DAY_MS) + 1;
  if (days < 1 || days > RANGE_MAX_DAYS) return null;
  const previousTo = daysBefore(dateOf(from), 1);
  return { from, to, previousFrom: daysBefore(dateOf(previousTo), days - 1), previousTo, days };
}

/** Every day of a range, oldest first. */
export const daysOf = (from: SocialDay, to: SocialDay): SocialDay[] => {
  const days: SocialDay[] = [];
  for (let at = dateOf(from).getTime(); at <= dateOf(to).getTime(); at += DAY_MS) days.push(dayOf(new Date(at)));
  return days;
};

export const NO_METRICS: SocialMetrics = { impressions: null, reach: null, views: null, likes: null, comments: null, shares: null, saves: null, clicks: null };

/** What counts as an engagement. */
export const ENGAGEMENT_METRICS = ["likes", "comments", "shares", "saves"] as const;

/** What an engagement rate was divided by. `mixed`: a rate across channels that do not give the same one. */
export const RATE_BASES = ["reach", "impressions", "views", "mixed"] as const;
export type RateBase = (typeof RATE_BASES)[number];

const sumGiven = (values: (number | null)[]): number | null => {
  const given = values.filter((value): value is number => value !== null);
  return given.length === 0 ? null : given.reduce((sum, value) => sum + value, 0);
};

/** The mean of the values given. Null when none is. */
export const meanOf = (values: (number | null)[]): number | null => {
  const given = values.filter((value): value is number => value !== null);
  return given.length === 0 ? null : given.reduce((sum, value) => sum + value, 0) / given.length;
};

/** Likes + comments + shares + saves, of those the channel gives. Null when it gives none of them. */
export const engagementsOf = (metrics: SocialMetrics): number | null => sumGiven(ENGAGEMENT_METRICS.map((metric) => metrics[metric]));

/** Each number added up over rows. A number no row gives stays null: it is not a 0. */
export const sumMetrics = (rows: SocialMetrics[]): SocialMetrics => Object.fromEntries(SOCIAL_METRICS.map((metric) => [metric, sumGiven(rows.map((row) => row[metric]))])) as SocialMetrics;

/** What a rate is divided by: reach; impressions where there is no reach; views where there is neither. */
function baseOf(metrics: SocialMetrics): { base: Exclude<RateBase, "mixed">; value: number } | null {
  for (const base of ["reach", "impressions", "views"] as const) {
    const value = metrics[base];
    if (value !== null && value > 0) return { base, value };
  }
  return null;
}

export interface Rate {
  /** Engagements for each one reached: 0.05 is 5%. Null when there is nothing to divide, or to divide by. */
  engagementRate: number | null;
  rateBase: RateBase | null;
}

/**
 * The engagement rate of several things together (channels, or posts): their engagements over
 * their bases, each with its own base. One that has no engagements or no base is left out of both.
 */
export function combinedRate(each: SocialMetrics[]): Rate {
  let engagements = 0;
  let over = 0;
  const bases = new Set<Exclude<RateBase, "mixed">>();
  for (const metrics of each) {
    const own = engagementsOf(metrics);
    const base = baseOf(metrics);
    if (own === null || !base) continue;
    engagements += own;
    over += base.value;
    bases.add(base.base);
  }
  if (over === 0) return { engagementRate: null, rateBase: null };
  return { engagementRate: engagements / over, rateBase: bases.size === 1 ? [...bases][0]! : "mixed" };
}

export const rateOf = (metrics: SocialMetrics): Rate => combinedRate([metrics]);

export type Numbers = SocialMetrics & Rate & { engagements: number | null };

/** One thing's numbers (a post, a channel's day) with what is worked out from them. */
export const numbersOf = (metrics: SocialMetrics): Numbers => ({ ...sumMetrics([metrics]), engagements: engagementsOf(metrics), ...rateOf(metrics) });

/** Several things' numbers as one: sums, and the rate of them together. */
export function totalOf(each: SocialMetrics[]): Numbers {
  const sum = sumMetrics(each);
  return { ...sum, engagements: engagementsOf(sum), ...combinedRate(each) };
}

/** How far a number moved from what it is compared with: 0.25 is a quarter more. Null when either is missing, or there was nothing before. */
export const changeOf = (value: number | null, before: number | null): number | null => (value === null || before === null || before === 0 ? null : (value - before) / before);

/** The numbers the overview shows as tiles, in their order. */
export const TILE_METRICS = ["followers", "reach", "impressions", "views", "engagements", "engagementRate", "likes", "comments", "shares", "saves", "clicks", "posts"] as const;
export type TileMetric = (typeof TILE_METRICS)[number];

/** One channel over one period. */
export interface ChannelPeriod {
  channel: SocialChannel;
  /** What it received over the period's days. */
  metrics: SocialMetrics;
  /** Its followers on the period's last day that has any. */
  followers: number | null;
  /** Posts published in the period. */
  posts: number;
}

export interface Tile {
  metric: TileMetric;
  value: number | null;
  previous: number | null;
  /** `value - previous`. */
  difference: number | null;
  change: number | null;
  /** The channels whose number is not in `value`, because they do not give it. */
  leftOut: SocialChannel[];
}

function tileValue(metric: TileMetric, periods: ChannelPeriod[]): { value: number | null; leftOut: SocialChannel[] } {
  if (metric === "posts") return { value: periods.reduce((sum, period) => sum + period.posts, 0), leftOut: [] };
  if (metric === "engagementRate") return { value: combinedRate(periods.map((period) => period.metrics)).engagementRate, leftOut: periods.filter((period) => rateOf(period.metrics).engagementRate === null).map((period) => period.channel) };
  const values = periods.map((period) => (metric === "followers" ? period.followers : metric === "engagements" ? engagementsOf(period.metrics) : period.metrics[metric]));
  return { value: sumGiven(values), leftOut: periods.filter((_, index) => values[index] === null).map((period) => period.channel) };
}

/** The tiles of some channels over a period, each against the period before. */
export function tilesOf(current: ChannelPeriod[], previous: ChannelPeriod[]): Tile[] {
  return TILE_METRICS.map((metric) => {
    const { value, leftOut } = tileValue(metric, current);
    const before = tileValue(metric, previous).value;
    return { metric, value, previous: before, difference: value === null || before === null ? null : value - before, change: changeOf(value, before), leftOut };
  });
}

/** The fewest posts a period must hold before "when posts do best" says anything. */
export const BEST_TIMES_MIN_POSTS = 10;

export interface TimeCell {
  /** 1 is Monday, 7 is Sunday. */
  weekday: number;
  /** 0 to 23, in the time the request asked for. */
  hour: number;
  posts: number;
  engagementRate: number | null;
}

/** Posts by the weekday and hour they went out, `offsetMinutes` ahead of UTC, with the mean of their rates. Only the hours that hold a post. */
export function timeCells(posts: { publishedAt: Date; metrics: SocialMetrics }[], offsetMinutes: number): TimeCell[] {
  const cells = new Map<string, { weekday: number; hour: number; rates: (number | null)[] }>();
  for (const post of posts) {
    const local = new Date(post.publishedAt.getTime() + offsetMinutes * 60_000);
    const weekday = local.getUTCDay() === 0 ? 7 : local.getUTCDay();
    const hour = local.getUTCHours();
    const key = `${String(weekday)}:${String(hour)}`;
    const cell = cells.get(key) ?? { weekday, hour, rates: [] };
    cell.rates.push(rateOf(post.metrics).engagementRate);
    cells.set(key, cell);
  }
  return [...cells.values()].map((cell) => ({ weekday: cell.weekday, hour: cell.hour, posts: cell.rates.length, engagementRate: meanOf(cell.rates) })).sort((a, b) => a.weekday - b.weekday || a.hour - b.hour);
}

import { type SocialMetrics } from "@/infra/providers/social/social.port";
import { changeOf, combinedRate, daysOf, engagementsOf, meanOf, NO_METRICS, numbersOf, rangeOf, rateOf, sumMetrics, tilesOf, timeCells, totalOf } from "./analytics-numbers";

const at = (iso: string) => new Date(iso);
const now = at("2026-03-10T12:00:00.000Z");
const of = (over: Partial<SocialMetrics>): SocialMetrics => ({ ...NO_METRICS, ...over });

describe("analytics numbers", () => {
  describe("a range", () => {
    it("a named period ends today and is compared with the days of the same length before it", () => {
      expect(rangeOf(now, {})).toEqual({ from: "2026-02-09", to: "2026-03-10", previousFrom: "2026-01-10", previousTo: "2026-02-08", days: 30 });
      expect(rangeOf(now, { period: "today" })).toEqual({ from: "2026-03-10", to: "2026-03-10", previousFrom: "2026-03-09", previousTo: "2026-03-09", days: 1 });
      expect(rangeOf(now, { period: "7d" })).toMatchObject({ from: "2026-03-04", previousFrom: "2026-02-25", previousTo: "2026-03-03", days: 7 });
    });

    it("two days of the person's own, both included, win over a named period", () => {
      expect(rangeOf(now, { period: "7d", from: "2026-01-01", to: "2026-01-31" })).toEqual({ from: "2026-01-01", to: "2026-01-31", previousFrom: "2025-12-01", previousTo: "2025-12-31", days: 31 });
      expect(rangeOf(now, { from: "2025-01-01", to: "2026-01-01" })?.days).toBe(366);
    });

    it("is refused when a day is missing or not a day, the days are the wrong way round, or more than 366 apart", () => {
      expect(rangeOf(now, { from: "2026-01-01" })).toBeNull();
      expect(rangeOf(now, { to: "2026-01-01" })).toBeNull();
      expect(rangeOf(now, { from: "2026-02-30", to: "2026-03-01" })).toBeNull();
      expect(rangeOf(now, { from: "2026-01-02", to: "2026-01-01" })).toBeNull();
      expect(rangeOf(now, { from: "2025-01-01", to: "2026-01-02" })).toBeNull();
    });

    it("lists its days, across a month's end", () => {
      expect(daysOf("2026-02-27", "2026-03-01")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
    });
  });

  it("engagements are the likes, comments, shares and saves a channel gives; none given is not 0", () => {
    expect(engagementsOf(of({ likes: 4, comments: 1, shares: 0, saves: null }))).toBe(5);
    expect(engagementsOf(of({ reach: 100 }))).toBeNull();
    expect(engagementsOf(of({ likes: 0 }))).toBe(0);
  });

  it("a sum keeps a number no row gives apart from 0", () => {
    expect(sumMetrics([of({ reach: 5, likes: 1 }), of({ reach: 7 })])).toEqual(of({ reach: 12, likes: 1 }));
    expect(sumMetrics([])).toEqual(NO_METRICS);
    expect(meanOf([4, null, 8])).toBe(6);
    expect(meanOf([null])).toBeNull();
  });

  it("the rate is over reach, over impressions without reach, over views without either, and says which", () => {
    expect(rateOf(of({ likes: 5, reach: 100, impressions: 400 }))).toEqual({ engagementRate: 0.05, rateBase: "reach" });
    expect(rateOf(of({ likes: 5, impressions: 400, views: 50 }))).toEqual({ engagementRate: 0.0125, rateBase: "impressions" });
    expect(rateOf(of({ likes: 5, reach: 0, views: 50 }))).toEqual({ engagementRate: 0.1, rateBase: "views" });
    expect(rateOf(of({ likes: 5 }))).toEqual({ engagementRate: null, rateBase: null });
    expect(rateOf(of({ reach: 100 }))).toEqual({ engagementRate: null, rateBase: null });
  });

  it("a rate across channels divides each by its own base, and leaves out one that has none", () => {
    const instagram = of({ likes: 10, reach: 100 });
    const tiktok = of({ likes: 30, views: 300 });
    expect(combinedRate([instagram, tiktok])).toEqual({ engagementRate: 0.1, rateBase: "mixed" });
    expect(combinedRate([instagram, of({ likes: 99 })])).toEqual({ engagementRate: 0.1, rateBase: "reach" });
    expect(totalOf([instagram, tiktok])).toMatchObject({ likes: 40, reach: 100, views: 300, saves: null, engagements: 40, engagementRate: 0.1, rateBase: "mixed" });
    expect(numbersOf(instagram)).toMatchObject({ likes: 10, engagements: 10, engagementRate: 0.1, rateBase: "reach" });
  });

  it("a change is a share of what was before; nothing before, or either missing, is no change to show", () => {
    expect(changeOf(150, 100)).toBe(0.5);
    expect(changeOf(50, 100)).toBe(-0.5);
    expect(changeOf(50, 0)).toBeNull();
    expect(changeOf(null, 100)).toBeNull();
    expect(changeOf(50, null)).toBeNull();
  });

  it("tiles add channels up, name the channels a number leaves out, and compare with the period before", () => {
    const tiles = tilesOf(
      [
        { channel: "instagram", metrics: of({ reach: 100, likes: 10 }), followers: 500, posts: 3 },
        { channel: "tiktok", metrics: of({ views: 300, likes: 30 }), followers: null, posts: 1 },
      ],
      [
        { channel: "instagram", metrics: of({ reach: 80, likes: 4 }), followers: 480, posts: 2 },
        { channel: "tiktok", metrics: NO_METRICS, followers: null, posts: 0 },
      ],
    );
    const tile = (metric: string) => tiles.find((each) => each.metric === metric);
    expect(tile("reach")).toEqual({ metric: "reach", value: 100, previous: 80, difference: 20, change: 0.25, leftOut: ["tiktok"] });
    expect(tile("followers")).toMatchObject({ value: 500, previous: 480, difference: 20, leftOut: ["tiktok"] });
    expect(tile("engagements")).toMatchObject({ value: 40, previous: 4, leftOut: [] });
    expect(tile("engagementRate")).toMatchObject({ value: 0.1, previous: 0.05, leftOut: [] });
    expect(tile("clicks")).toEqual({ metric: "clicks", value: null, previous: null, difference: null, change: null, leftOut: ["instagram", "tiktok"] });
    expect(tile("posts")).toEqual({ metric: "posts", value: 4, previous: 2, difference: 2, change: 1, leftOut: [] });
    expect(tilesOf([], []).find((each) => each.metric === "posts")).toMatchObject({ value: 0, change: null });
  });

  it("posts are grouped by the weekday and hour they went out, in the time asked for", () => {
    const posts = [
      { publishedAt: at("2026-03-09T23:30:00.000Z"), metrics: of({ likes: 10, reach: 100 }) },
      { publishedAt: at("2026-03-09T23:10:00.000Z"), metrics: of({ likes: 30, reach: 100 }) },
      { publishedAt: at("2026-03-08T09:00:00.000Z"), metrics: of({ reach: 100 }) },
    ];
    // 2026-03-09 is a Monday.
    expect(timeCells(posts, 0)).toEqual([
      { weekday: 1, hour: 23, posts: 2, engagementRate: 0.2 },
      { weekday: 7, hour: 9, posts: 1, engagementRate: null },
    ]);
    // Two hours ahead of UTC, Monday's late posts went out on Tuesday.
    expect(timeCells(posts, 120).map((cell) => [cell.weekday, cell.hour])).toEqual([[2, 1], [7, 11]]);
    expect(timeCells(posts, -600).map((cell) => [cell.weekday, cell.hour])).toEqual([[1, 13], [6, 23]]);
  });
});

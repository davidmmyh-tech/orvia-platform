import { dateOf, dayOf, daysBefore, HISTORY_DAYS, isRewritten, metricsChanged, metricsOf, readFrom, REWRITE_DAYS } from "./analytics-rules";

const at = (iso: string) => new Date(iso);
const numbers = { impressions: 10, reach: 8, views: 9, likes: 2, comments: 1, shares: 0, saves: null, clicks: null };

describe("analytics rules", () => {
  it("a day is the UTC day an instant falls on", () => {
    expect(dayOf(at("2026-03-10T23:59:59.999Z"))).toBe("2026-03-10");
    expect(dayOf(at("2026-03-11T00:00:00.000Z"))).toBe("2026-03-11");
    expect(dateOf("2026-03-10").toISOString()).toBe("2026-03-10T00:00:00.000Z");
    expect(daysBefore(at("2026-03-01T08:00:00.000Z"), 1)).toBe("2026-02-28");
  });

  it("the first read asks for the whole history, later ones for the days still corrected", () => {
    const now = at("2026-03-10T12:00:00.000Z");
    expect(readFrom(now, null)).toBe(daysBefore(now, HISTORY_DAYS));
    expect(readFrom(now, at("2026-03-10T06:00:00.000Z"))).toBe("2026-03-07");
  });

  it("a read after a gap asks for the days missed, never further back than the history", () => {
    const now = at("2026-03-10T12:00:00.000Z");
    expect(readFrom(now, at("2026-02-20T06:00:00.000Z"))).toBe("2026-02-17");
    expect(readFrom(now, at("2025-06-01T00:00:00.000Z"))).toBe(daysBefore(now, HISTORY_DAYS));
  });

  it("only today and the days just before it are written again", () => {
    const now = at("2026-03-10T12:00:00.000Z");
    expect(isRewritten("2026-03-10", now)).toBe(true);
    expect(isRewritten(daysBefore(now, REWRITE_DAYS), now)).toBe(true);
    expect(isRewritten(daysBefore(now, REWRITE_DAYS + 1), now)).toBe(false);
  });

  it("numbers changed when any moved, came or went; a number not given is not a 0", () => {
    expect(metricsChanged(numbers, { ...numbers })).toBe(false);
    expect(metricsChanged(numbers, { ...numbers, likes: 3 })).toBe(true);
    expect(metricsChanged(numbers, { ...numbers, saves: 0 })).toBe(true);
    expect(metricsChanged(numbers, { ...numbers, shares: null })).toBe(true);
  });

  it("takes the numbers alone out of a row that holds more", () => {
    expect(metricsOf({ ...numbers, id: "x", followers: 5 } as typeof numbers)).toEqual(numbers);
  });
});

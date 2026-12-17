import { describe, expect, it } from "vitest";
import { chosenPeriod, readSearch, scopeOf } from "./analytics-search";

describe("the analytics page's address", () => {
  it("keeps the tab, the period and the channel it knows, and drops the rest", () => {
    expect(readSearch({ tab: "posts", period: "7d", channel: "tiktok", page: 3 })).toEqual({ tab: "posts", period: "7d", channel: "tiktok" });
    expect(readSearch({ tab: "money", period: "1y", channel: "radio" })).toEqual({ tab: undefined, period: undefined, channel: undefined });
  });

  it("two well-formed days win over a named period; one alone, or a malformed one, is no range", () => {
    expect(readSearch({ period: "7d", from: "2026-11-01", to: "2026-11-20" })).toEqual({ tab: undefined, from: "2026-11-01", to: "2026-11-20", channel: undefined });
    expect(readSearch({ period: "7d", from: "2026-11-01" })).toMatchObject({ period: "7d" });
    expect(readSearch({ from: "1/11/2026", to: "2026-11-20" })).not.toHaveProperty("from");
    expect(readSearch({ from: 20261101, to: "2026-11-20" })).not.toHaveProperty("to");
  });

  it("asks the API for what the address says, and for nothing when it names no period: the default is the API's", () => {
    expect(scopeOf({})).toEqual({});
    expect(scopeOf({ tab: "audience", period: "today", channel: "linkedin" })).toEqual({ period: "today", channel: "linkedin" });
    expect(scopeOf({ from: "2026-11-01", to: "2026-11-20", period: "7d" })).toEqual({ from: "2026-11-01", to: "2026-11-20" });
  });

  it("says which period the control shows", () => {
    expect(chosenPeriod({})).toBe("30d");
    expect(chosenPeriod({ period: "90d" })).toBe("90d");
    expect(chosenPeriod({ from: "2026-11-01", to: "2026-11-20" })).toBe("custom");
  });
});

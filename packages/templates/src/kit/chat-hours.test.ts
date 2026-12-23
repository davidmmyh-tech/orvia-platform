import { describe, expect, it } from "vitest";
import { chatHoursSchema, DEFAULT_CHAT_HOURS, nextOpening, readChatHours, withinHours } from "./chat-hours.ts";

const CAIRO = "Africa/Cairo";
// 2026-12-22 is a Tuesday; Cairo is UTC+2 in winter.
const at = (iso: string) => new Date(iso);

describe("withinHours", () => {
  it("reads the time in the store's time zone", () => {
    expect(withinHours(DEFAULT_CHAT_HOURS, at("2026-12-22T08:00:00Z"), CAIRO)).toBe(true); // 10:00 Cairo
    expect(withinHours(DEFAULT_CHAT_HOURS, at("2026-12-22T07:59:00Z"), CAIRO)).toBe(false); // 09:59
    expect(withinHours(DEFAULT_CHAT_HOURS, at("2026-12-22T16:00:00Z"), CAIRO)).toBe(false); // 18:00, the end
    expect(withinHours(DEFAULT_CHAT_HOURS, at("2026-12-25T10:00:00Z"), CAIRO)).toBe(false); // Friday
  });
});

describe("nextOpening", () => {
  it("is later today, or the next day with hours", () => {
    expect(nextOpening(DEFAULT_CHAT_HOURS, at("2026-12-22T05:00:00Z"), CAIRO)).toEqual({ weekday: 2, from: "10:00" });
    expect(nextOpening(DEFAULT_CHAT_HOURS, at("2026-12-24T17:00:00Z"), CAIRO)).toEqual({ weekday: 0, from: "10:00" }); // Thursday evening: Sunday
    expect(nextOpening({ days: { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } }, at("2026-12-22T05:00:00Z"), CAIRO)).toBeNull();
  });
});

describe("chatHoursSchema", () => {
  it("takes up to two spans a day, in order, each ending after it starts", () => {
    const day = (spans: Array<{ from: string; to: string }>) => ({ days: { ...DEFAULT_CHAT_HOURS.days, "1": spans } });
    expect(chatHoursSchema.safeParse(day([{ from: "09:00", to: "13:00" }, { from: "15:00", to: "20:00" }])).success).toBe(true);
    expect(chatHoursSchema.safeParse(day([{ from: "13:00", to: "09:00" }])).success).toBe(false);
    expect(chatHoursSchema.safeParse(day([{ from: "09:00", to: "14:00" }, { from: "13:00", to: "20:00" }])).success).toBe(false);
    expect(chatHoursSchema.safeParse(day([{ from: "09:00", to: "10:00" }, { from: "11:00", to: "12:00" }, { from: "13:00", to: "14:00" }])).success).toBe(false);
    expect(chatHoursSchema.safeParse(day([{ from: "9:00", to: "10:00" }])).success).toBe(false);
  });
  it("falls back to the defaults for what does not read", () => {
    expect(readChatHours({ days: "always" })).toEqual(DEFAULT_CHAT_HOURS);
  });
});

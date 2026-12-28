import { addDays, dayOf, daysBetween, instantAt, offsetMinutes, startOf, zoneBehind } from "./zone-days";

const CAIRO = "Africa/Cairo";

describe("days and hours on another clock", () => {
  it("knows how far ahead of UTC a zone is on a date, Egypt's summer clock included", () => {
    expect(offsetMinutes(new Date("2027-01-14T12:00:00Z"), CAIRO)).toBe(120);
    expect(offsetMinutes(new Date("2027-07-14T12:00:00Z"), CAIRO)).toBe(180);
    expect(offsetMinutes(new Date("2027-07-14T12:00:00Z"), "+04:00")).toBe(240);
  });

  it("reads a browser's offset, minutes behind UTC, as a zone", () => {
    expect([-120, -330, 0, 300].map(zoneBehind)).toEqual(["+02:00", "+05:30", "+00:00", "-05:00"]);
    expect(offsetMinutes(new Date("2027-01-14T12:00:00Z"), zoneBehind(-330))).toBe(330);
  });

  it("turns a day and a time into the instant the clock shows them, the same hour before and after the clock changes", () => {
    expect(instantAt("2027-01-14", "18:30", CAIRO).toISOString()).toBe("2027-01-14T16:30:00.000Z");
    // Egypt's clocks go forward on the last Friday of April.
    expect(instantAt("2027-05-02", "18:30", CAIRO).toISOString()).toBe("2027-05-02T15:30:00.000Z");
    expect(instantAt("2027-01-14", "00:15", "+04:00").toISOString()).toBe("2027-01-13T20:15:00.000Z");
    expect(startOf("2027-03-02", CAIRO).toISOString()).toBe("2027-03-01T22:00:00.000Z");
  });

  it("names the day an instant falls in, and counts days", () => {
    expect(dayOf(new Date("2027-01-14T22:30:00Z"), CAIRO)).toBe("2027-01-15");
    expect(addDays("2027-02-27", 2)).toBe("2027-03-01");
    expect(daysBetween("2027-02-27", "2027-03-01")).toBe(2);
  });
});

import { describe, expect, it } from "vitest";
import { saidDates } from "./said-dates";

/** ICU puts a narrow space before AM and PM. */
const said = (words: string) => saidDates(words).replace(/\u202f/g, " ");

describe("saidDates", () => {
  it("says a date, with its time when it has one, as a day a person reads", () => {
    expect(said("One on the stitching, 2026-12-31 at 19:00; one on gifts, 2027-01-01.")).toBe("One on the stitching, Thursday, December 31 at 7:00 PM; one on gifts, Friday, January 1.");
  });

  it("in Arabic words, in Arabic, with the digits the app uses", () => {
    const words = said("بوست عن الشنطة، 2026-12-31 الساعة 20:00");
    expect(words).toContain("الخميس");
    expect(words).toContain("31 ديسمبر");
    expect(words).toContain("8:00");
    expect(words).not.toContain("2026-12-31");
  });

  it("leaves what is no date as it was written", () => {
    for (const words of ["Three posts", "Size 2027-02-31", "Order 12027-01-014", "Open 10:00 to 18:30"]) expect(saidDates(words)).toBe(words);
  });
});

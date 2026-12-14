import { dayRange, feedbackNumbers, notesStart } from "./ai-feedback";

describe("feedback for staff", () => {
  it("shows the first line of the notes, cut at 120 characters", () => {
    expect(notesStart(null)).toBeNull();
    expect(notesStart("  \n\n")).toBeNull();
    expect(notesStart("\n  First line.  \nSecond.")).toBe("First line.");
    const long = notesStart("x".repeat(300))!;
    expect(long).toHaveLength(120);
    expect(long.endsWith("…")).toBe(true);
  });

  it("reads a range of UTC days, the last day included", () => {
    expect(dayRange("2026-12-01", "2026-12-31")).toEqual({ gte: new Date("2026-12-01T00:00:00.000Z"), lt: new Date("2027-01-01T00:00:00.000Z") });
    expect(dayRange(undefined, "2026-12-31")).toEqual({ lt: new Date("2027-01-01T00:00:00.000Z") });
    expect(dayRange(undefined, undefined)).toEqual({});
  });

  it("counts per model and action, with reports by reason and the credits a good rating costs", () => {
    const item = (model: string | null, rating: "good" | "not_good", extra: Partial<{ action: string; reportReason: "wrong_facts" | "off_brand"; hasNotes: boolean; credits: number | null }> = {}) => ({
      model,
      action: "chat",
      rating,
      reportReason: null,
      hasNotes: false,
      credits: 3,
      ...extra,
    });
    const rows = feedbackNumbers([
      item("a", "good"),
      item("a", "good", { credits: 5 }),
      item("a", "not_good", { reportReason: "wrong_facts", hasNotes: true, credits: 4 }),
      item("a", "not_good", { reportReason: "wrong_facts" }),
      item("a", "not_good", { reportReason: "off_brand", credits: null }),
      item("b", "not_good"),
      item("a", "good", { action: "draft" }),
    ]);
    expect(rows).toEqual([
      {
        model: "a",
        action: "chat",
        good: 2,
        notGood: 3,
        reports: 3,
        notes: 1,
        reasons: [
          { reason: "wrong_facts", count: 2 },
          { reason: "off_brand", count: 1 },
        ],
        // 3 + 5 + 4 + 3 + 0 credits over 2 good ratings.
        creditsPerGood: 7.5,
      },
      { model: "a", action: "draft", good: 1, notGood: 0, reports: 0, notes: 0, reasons: [], creditsPerGood: 3 },
      { model: "b", action: "chat", good: 0, notGood: 1, reports: 0, notes: 0, reasons: [], creditsPerGood: null },
    ]);
    expect(feedbackNumbers([])).toEqual([]);
  });
});

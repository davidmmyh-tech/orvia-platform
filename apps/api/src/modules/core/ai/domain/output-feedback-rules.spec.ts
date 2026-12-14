import { canRate, feedbackProblems, MAX_FEEDBACK_NOTES, normaliseFeedback } from "./output-feedback-rules";

describe("output feedback rules", () => {
  it("accepts a rating alone, and a report with or without notes", () => {
    expect(feedbackProblems({ rating: "good" })).toEqual([]);
    expect(feedbackProblems({ rating: "not_good" })).toEqual([]);
    expect(feedbackProblems({ rating: "not_good", reportReason: "wrong_facts" })).toEqual([]);
    expect(feedbackProblems({ rating: "not_good", reportReason: "other", notes: "The price is invented." })).toEqual([]);
  });

  it("a report needs a reason, and belongs to a not-good rating", () => {
    expect(feedbackProblems({ rating: "not_good", notes: "Wrong." })).toEqual([{ field: "notes", rule: "needs_reason" }]);
    expect(feedbackProblems({ rating: "good", reportReason: "unsafe" })).toEqual([{ field: "reportReason", rule: "only_with_not_good" }]);
    expect(feedbackProblems({ rating: "not_good", reportReason: "other", notes: "x".repeat(MAX_FEEDBACK_NOTES + 1) })).toEqual([{ field: "notes", rule: "too_long" }]);
    expect(feedbackProblems({ rating: "not_good", reportReason: "other", notes: "x".repeat(MAX_FEEDBACK_NOTES) })).toEqual([]);
  });

  it("stores notes trimmed, empty as null, and drops the report when the rating turns good", () => {
    expect(normaliseFeedback({ rating: "not_good", reportReason: "off_brand", notes: "  Too formal.  " })).toEqual({ rating: "not_good", reportReason: "off_brand", notes: "Too formal." });
    expect(normaliseFeedback({ rating: "not_good", reportReason: "off_brand", notes: "   " })).toEqual({ rating: "not_good", reportReason: "off_brand", notes: null });
    expect(normaliseFeedback({ rating: "good" })).toEqual({ rating: "good", reportReason: null, notes: null });
  });

  it("only a reply that was written can be rated", () => {
    expect(canRate({ role: "assistant", status: "complete" })).toBe(true);
    expect(canRate({ role: "assistant", status: "stopped" })).toBe(true);
    expect(canRate({ role: "assistant", status: "failed" })).toBe(false);
    expect(canRate({ role: "user", status: "complete" })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { REPORT_NOTE_MAX, reportBody, reportProblems } from "./report-rules";

describe("reportProblems", () => {
  it("needs a reason from the list, and an email only if one is given", () => {
    expect(reportProblems({ reason: "scam", note: "", email: "" })).toEqual([]);
    expect(reportProblems({ reason: "scam", note: "x", email: " visitor-1@example.test " })).toEqual([]);
    expect(reportProblems({ reason: "", note: "", email: "" })).toEqual([{ field: "reason", rule: "required" }]);
    expect(reportProblems({ reason: "spam", note: "", email: "not an address" })).toEqual([
      { field: "reason", rule: "required" },
      { field: "email", rule: "invalid" },
    ]);
  });
});

describe("reportBody", () => {
  it("leaves empty fields out and keeps the note within its length", () => {
    expect(reportBody({ reason: "other", note: "  ", email: "" })).toEqual({ reason: "other" });
    expect(reportBody({ reason: "scam", note: " Took my money. ", email: " visitor-1@example.test " })).toEqual({ reason: "scam", note: "Took my money.", contactEmail: "visitor-1@example.test" });
    expect(reportBody({ reason: "scam", note: "x".repeat(REPORT_NOTE_MAX + 5), email: "" }).note).toHaveLength(REPORT_NOTE_MAX);
  });
});

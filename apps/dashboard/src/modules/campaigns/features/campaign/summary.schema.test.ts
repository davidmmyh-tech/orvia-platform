import { describe, expect, it } from "vitest";
import { SUMMARY_MAX_WORDS, summarySchema, wordCount } from "./summary.schema";

const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

describe("summarySchema", () => {
  it("counts words across lines", () => {
    expect(wordCount("  Goal: sell\nDecisions: none  ")).toBe(4);
    expect(wordCount("")).toBe(0);
  });

  it("takes up to 300 words, trimmed, and an empty text to clear it", () => {
    expect(summarySchema.parse({ summary: "  Goal: sell  " })).toEqual({ summary: "Goal: sell" });
    expect(summarySchema.safeParse({ summary: "" }).success).toBe(true);
    expect(summarySchema.safeParse({ summary: words(SUMMARY_MAX_WORDS) }).success).toBe(true);
    expect(summarySchema.safeParse({ summary: words(SUMMARY_MAX_WORDS + 1) }).success).toBe(false);
  });
});

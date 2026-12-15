/**
 * The working summary's form rules. Mirrors the API's CorrectSummaryDto and its word cap
 * (SUMMARY_MAX_WORDS and MAX_SUMMARY_LENGTH in campaign-rules.ts), which checks again.
 */
import { z } from "zod";

export const SUMMARY_MAX_WORDS = 300;
const MAX_SUMMARY_LENGTH = 4_000;

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Empty clears the summary. */
export const summarySchema = z.object({
  summary: z
    .string()
    .trim()
    .max(MAX_SUMMARY_LENGTH, { error: "validation.tooLong" })
    .refine((text) => wordCount(text) <= SUMMARY_MAX_WORDS, { error: "validation.tooLong" }),
});

export type SummaryValues = z.infer<typeof summarySchema>;

/** The report form of a reply: the reasons offered and an optional note (output-feedback.md). Pure. */
import { z } from "zod";
import type { FeedbackReason } from "../../shared/chat.service";

/** Why a reply is reported, in the order shown (output-feedback.md). */
export const REPORT_REASONS = [
  "wrong_language",
  "wrong_facts",
  "off_brand",
  "broken_text",
  "wrong_product",
  "unsafe",
  "other",
] as const satisfies readonly FeedbackReason[];

export const MAX_REPORT_NOTES = 1000;

/** A report: a reason from the list, and optional notes. Pure: no React. */
export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS, { error: "validation.required" }),
  notes: z.string().trim().max(MAX_REPORT_NOTES, { error: "validation.tooLong" }),
});
export type ReportValues = z.infer<typeof reportSchema>;

export const toReport = (values: ReportValues) => ({
  rating: "not_good" as const,
  reportReason: values.reason,
  notes: values.notes || null,
});

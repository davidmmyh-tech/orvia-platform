import type { FeedbackRating, FeedbackReason } from "../../../../generated/prisma/enums";

export const MAX_FEEDBACK_NOTES = 1_000;

export interface FeedbackInput {
  rating: FeedbackRating;
  reportReason?: FeedbackReason | null;
  notes?: string | null;
}

export interface FeedbackProblem {
  field: "reportReason" | "notes";
  rule: "only_with_not_good" | "needs_reason" | "too_long";
}

/**
 * The rules of one feedback item (docs/features/output-feedback.md): a rating alone is enough; a
 * report is a reason on a not-good rating; notes belong to a report and are optional.
 */
export function feedbackProblems(input: FeedbackInput): FeedbackProblem[] {
  const problems: FeedbackProblem[] = [];
  const notes = input.notes?.trim() ?? "";
  if (input.reportReason && input.rating !== "not_good") problems.push({ field: "reportReason", rule: "only_with_not_good" });
  if (notes && !input.reportReason) problems.push({ field: "notes", rule: "needs_reason" });
  if (notes.length > MAX_FEEDBACK_NOTES) problems.push({ field: "notes", rule: "too_long" });
  return problems;
}

/** What is stored: a reason only on a report, notes trimmed, empty as null. */
export function normaliseFeedback(input: FeedbackInput): { rating: FeedbackRating; reportReason: FeedbackReason | null; notes: string | null } {
  const reportReason = input.rating === "not_good" ? (input.reportReason ?? null) : null;
  const notes = reportReason ? input.notes?.trim() || null : null;
  return { rating: input.rating, reportReason, notes };
}

/** What a reply must be to be rated: written by the team, and not a failure (a failed reply has no output). */
export const canRate = (message: { role: string; status: string }): boolean => message.role === "assistant" && message.status !== "failed";

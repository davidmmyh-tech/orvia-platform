/**
 * What a visitor's report holds (docs/features/sites/abuse-controls.md), checked before it is
 * sent so the person sees what is wrong at once. It mirrors the API's `CreateStoreReportDto`,
 * which still decides. Pure.
 */
export const REPORT_REASONS = ["scam", "illegal_products", "counterfeit", "offensive", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_NOTE_MAX = 1000;
const EMAIL_MAX = 254;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ReportInput {
  reason: string;
  note: string;
  email: string;
}

export type ReportProblem = { field: "reason"; rule: "required" } | { field: "email"; rule: "invalid" };

export const isReason = (value: string): value is ReportReason => (REPORT_REASONS as readonly string[]).includes(value);

export function reportProblems({ reason, email }: ReportInput): ReportProblem[] {
  const problems: ReportProblem[] = [];
  if (!isReason(reason)) problems.push({ field: "reason", rule: "required" });
  const address = email.trim();
  if (address && (address.length > EMAIL_MAX || !EMAIL.test(address))) problems.push({ field: "email", rule: "invalid" });
  return problems;
}

/** The body the API takes: empty fields are left out. */
export function reportBody({ reason, note, email }: ReportInput): { reason: string; note?: string; contactEmail?: string } {
  const text = note.trim().slice(0, REPORT_NOTE_MAX);
  const address = email.trim();
  return { reason, ...(text ? { note: text } : {}), ...(address ? { contactEmail: address } : {}) };
}

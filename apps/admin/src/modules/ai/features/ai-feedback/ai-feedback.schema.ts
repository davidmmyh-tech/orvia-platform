/**
 * The feedback list's filters, kept in the page address so a filtered list can be shared
 * (output-feedback.md). Pure.
 */
import type { FeedbackFilter, FeedbackNumbers } from "../../shared/ai-feedback.service";
import { KINDS, REASONS } from "../../shared/feedback-labels";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | undefined => (options.includes(value as T) ? (value as T) : undefined);
const text = (value: unknown, max: number): string | undefined => (typeof value === "string" && value !== "" && value.length <= max ? value : undefined);
const day = (value: unknown): string | undefined => (typeof value === "string" && DAY.test(value) ? value : undefined);

/** The filters read from the page address; anything unknown is dropped. Pure. */
export function parseFilter(search: Record<string, unknown>): FeedbackFilter {
  return {
    rating: oneOf(search.rating, ["good", "not_good"] as const),
    reportReason: oneOf(search.reportReason, REASONS),
    status: oneOf(search.status, ["new", "reviewed"] as const),
    kind: oneOf(search.kind, KINDS),
    model: text(search.model, 120),
    action: text(search.action, 40),
    workspaceId: text(search.workspaceId, 36),
    from: day(search.from),
    to: day(search.to),
    page: typeof search.page === "number" && search.page > 1 ? search.page : undefined,
  };
}

/** The models and actions the numbers know of, for the filter lists. */
export function filterOptions(numbers: FeedbackNumbers | undefined): { models: string[]; actions: string[] } {
  const rows = numbers?.rows ?? [];
  const unique = (values: Array<string | null>) => [...new Set(values.filter((value): value is string => !!value))].sort();
  return { models: unique(rows.map((row) => row.model)), actions: unique(rows.map((row) => row.action)) };
}

/** The share of ratings that are good, as a whole percent; null without ratings. */
export const goodShare = (good: number, notGood: number): number | null => (good + notGood === 0 ? null : Math.round((good / (good + notGood)) * 100));

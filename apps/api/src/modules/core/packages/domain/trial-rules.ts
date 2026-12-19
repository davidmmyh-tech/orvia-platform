/**
 * Pure rules of the trial settings (trial-and-limits.md): what is wrong with a trial card, and the
 * trial as the landing shows it.
 */
import { emptyStringPaths, type TrialCard, trialCardSchema } from "@orvistra/content";
import type { ErrorDetail } from "@/common/errors/error-response";
import type { TrialSetting } from "@/generated/prisma/client";
import { LIMIT_FEATURES, parseLimits } from "@/modules/core/entitlements/entitlements.module";
import type { PublicTrialDto } from "./trial-setting.dto";

/** Problems in a trial card: its shape always; every string filled when it shows on the landing. */
export function trialCardProblems(card: unknown, complete: boolean): { card: TrialCard; problems: [] } | { card: null; problems: ErrorDetail[] } {
  const result = trialCardSchema.safeParse(card);
  if (!result.success) {
    return {
      card: null,
      problems: result.error.issues.flatMap((issue) => {
        const base = ["card", ...issue.path.map(String)];
        if (issue.code === "unrecognized_keys") return issue.keys.map((name) => ({ field: [...base, name].join("."), rule: "unknownField" }));
        return [{ field: base.join("."), rule: issue.code === "too_big" ? "tooLong" : "invalid" }];
      }),
    };
  }
  const empty = complete ? emptyStringPaths(result.data) : [];
  if (empty.length) return { card: null, problems: empty.map((field) => ({ field: `card.${field}`, rule: "required" })) };
  return { card: result.data, problems: [] };
}

/** The card the landing shows: only while the trial is on, shown, and its card complete. */
export function publicTrial(row: TrialSetting | null): PublicTrialDto | null {
  if (!row?.enabled || !row.showOnLanding) return null;
  const { card } = trialCardProblems(row.card, true);
  if (!card) return null;
  const limits = parseLimits(row.limits);
  return { days: row.days, limits: Object.fromEntries(LIMIT_FEATURES.map((f) => [f, limits[f]])), card };
}


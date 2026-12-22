/**
 * The free account form's rules (billing/free-account.md). Pure. The bound mirrors the API's
 * `MAX_FREE_AI_CREDITS` (`SetFreeAccountSettingDto.aiCredits`, 0 to 1,000,000); the API checks again.
 */
import { z } from "zod";
import type { FreeAccountSetting, SetFreeAccountBody } from "../../shared/packages.service";

export const MAX_FREE_AI_CREDITS = 1_000_000;

export const freeAccountSchema = z.object({
  aiCredits: z
    .string()
    .trim()
    .refine((value) => /^\d{1,7}$/.test(value) && Number(value) <= MAX_FREE_AI_CREDITS, {
      error: `Set a whole number from 0 to ${MAX_FREE_AI_CREDITS.toLocaleString("en")}.`,
    }),
});
export type FreeAccountValues = z.infer<typeof freeAccountSchema>;

/** Never saved: the form starts at 0, what new accounts get until it is saved. */
export const toFreeAccountValues = (saved: FreeAccountSetting | null): FreeAccountValues => ({
  aiCredits: String(saved?.aiCredits ?? 0),
});

/** The setting with the revision read (0 when never saved). */
export const toFreeAccountRequest = (
  values: FreeAccountValues,
  saved: FreeAccountSetting | null,
): SetFreeAccountBody => ({
  revision: saved?.revision ?? 0,
  aiCredits: Number(values.aiCredits),
});

/** The refusals the page totals, in its order: what a free account runs into. */
export const REFUSAL_KEYS = [
  "limit_refused_users",
  "limit_refused_workspaces",
  "plan_required_refused",
] as const;

/** One refusal's total over the days answered. */
export const refusalTotal = (refusals: Record<string, number[]>, key: string): number =>
  (refusals[key] ?? []).reduce((sum, n) => sum + n, 0);

import { z } from "zod";
import type { SetTrialSettingBody } from "./packages.service";

/**
 * Limits as the trial and the free plan edit them: each feature unlimited, or a most allowed.
 * Pure; the same rules as the API's.
 */

const MAX_LIMIT = 1_000_000;
export const LIMIT_KEYS = ["users", "workspaces", "aiCredits", "storageMb"] as const;
export type Limit = SetTrialSettingBody["limits"]["users"];
export type LimitsBody = SetTrialSettingBody["limits"];

const wholeNumber = (value: string, min: number, max: number) => /^\d{1,7}$/.test(value) && Number(value) >= min && Number(value) <= max;

const limitField = z.object({ unlimited: z.boolean(), max: z.string().trim() }).superRefine((value, ctx) => {
  if (value.unlimited) return;
  if (!wholeNumber(value.max, 0, MAX_LIMIT)) ctx.addIssue({ code: "custom", path: ["max"], message: `Set a whole number from 0 to ${MAX_LIMIT.toLocaleString("en")}, or choose unlimited.` });
});
export const limitsSchema = z.object({ users: limitField, workspaces: limitField, aiCredits: limitField, storageMb: limitField });
export type LimitsValues = z.infer<typeof limitsSchema>;

export const EMPTY_LIMITS: LimitsValues = { users: { unlimited: false, max: "" }, workspaces: { unlimited: false, max: "" }, aiCredits: { unlimited: false, max: "" }, storageMb: { unlimited: false, max: "" } };

const limitValue = (limit: Limit) => ({ unlimited: limit.unlimited, max: limit.unlimited || limit.max === null ? "" : String(limit.max) });
const toLimit = (value: { unlimited: boolean; max: string }): Limit => (value.unlimited ? { unlimited: true, max: null } : { unlimited: false, max: Number(value.max) });

export const toLimitsValues = (limits: LimitsBody): LimitsValues => ({ users: limitValue(limits.users), workspaces: limitValue(limits.workspaces), aiCredits: limitValue(limits.aiCredits), storageMb: limitValue(limits.storageMb) });
export const limitsRequest = (values: LimitsValues): LimitsBody => ({ users: toLimit(values.users), workspaces: toLimit(values.workspaces), aiCredits: toLimit(values.aiCredits), storageMb: toLimit(values.storageMb) });

/** How a limit reads in a locked summary. */
export const limitText = (limit: Limit): string => (limit.unlimited ? "Unlimited" : (limit.max ?? 0).toLocaleString("en"));

export { wholeNumber };

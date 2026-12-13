import { z } from "zod";
import type { LimitValue } from "../../shared/billing.service";

/** Pure rules, the same as the API's: a reason for every change, a day for the trial's end, a whole number or unlimited. */
const reason = z
  .string()
  .trim()
  .min(3, { error: "Write at least 3 characters." })
  .max(500, { error: "validation.tooLong" });

export const trialEndSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "validation.required" }),
  reason,
});
export type TrialEndValues = z.infer<typeof trialEndSchema>;

/** The new end keeps the trial's time of day, on the day picked (UTC). */
export const toTrialEndRequest = (values: TrialEndValues, currentEndsAt: string) => ({
  endsAt: `${values.day}T${currentEndsAt.slice(11)}`,
  reason: values.reason.trim(),
});

export const overrideSchema = z
  .object({ unlimited: z.boolean(), max: z.string().trim(), reason })
  .superRefine((value, ctx) => {
    if (!value.unlimited && !(/^\d{1,7}$/.test(value.max) && Number(value.max) <= 1_000_000)) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: "Set a whole number from 0 to 1,000,000, or choose unlimited.",
      });
    }
  });
export type OverrideValues = z.infer<typeof overrideSchema>;

export const toOverrideRequest = (
  values: OverrideValues,
): { limit: LimitValue; reason: string } => ({
  limit: values.unlimited
    ? { unlimited: true, max: null }
    : { unlimited: false, max: Number(values.max) },
  reason: values.reason.trim(),
});

export const clearSchema = z.object({ reason });
export type ClearValues = z.infer<typeof clearSchema>;

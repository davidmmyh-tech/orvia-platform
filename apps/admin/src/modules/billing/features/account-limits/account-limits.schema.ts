import { z } from "zod";
import type { GiveGiftBody, LimitFeature, LimitValue } from "../../shared/billing.service";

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

/** What can be given, in the order the dialog lists it. */
export const GIFT_FEATURES = ["aiCredits", "storageMb", "users", "workspaces"] as const satisfies readonly LimitFeature[];
export type GiftFeature = (typeof GIFT_FEATURES)[number];
export const GIFT_LABELS: Record<LimitFeature, string> = { aiCredits: "AI credits (never expire)", storageMb: "Storage (MB)", users: "Users", workspaces: "Workspaces" };
const GIFT_UNITS: Record<LimitFeature, [string, string]> = { aiCredits: ["AI credit", "AI credits"], storageMb: ["MB of storage", "MB of storage"], users: ["user", "users"], workspaces: ["workspace", "workspaces"] };

/** A gift in words: "500 AI credits", "1 workspace". */
export const giftText = (gift: { feature: LimitFeature; quantity: number }): string => `${gift.quantity.toLocaleString("en")} ${GIFT_UNITS[gift.feature][gift.quantity === 1 ? 0 : 1]}`;

export const giftSchema = z.object({
  feature: z.enum(GIFT_FEATURES),
  quantity: z
    .string()
    .trim()
    .refine((value) => /^\d{1,7}$/.test(value) && Number(value) >= 1 && Number(value) <= 1_000_000, { error: "Set a whole number from 1 to 1,000,000." }),
  message: z.string().trim().max(500, { error: "validation.tooLong" }),
  reason,
});
export type GiftValues = z.infer<typeof giftSchema>;

export const toGiftRequest = (values: GiftValues): GiveGiftBody => ({
  feature: values.feature,
  quantity: Number(values.quantity),
  reason: values.reason.trim(),
  message: values.message.trim() || null,
});

export const clearSchema = z.object({ reason });
export type ClearValues = z.infer<typeof clearSchema>;

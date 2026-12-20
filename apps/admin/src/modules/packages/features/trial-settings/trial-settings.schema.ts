/**
 * The trial settings form's rules, a section at a time (trial-and-limits.md). Mirrors the API's trial
 * setting body. Pure.
 */
import { z } from "zod";
import {
  EMPTY_LIMITS,
  limitsRequest,
  limitsSchema,
  type LimitsValues,
  toLimitsValues as limitsValuesOf,
  wholeNumber,
} from "../../shared/limits.schema";
import type { SetTrialSettingBody, TrialSetting } from "../../shared/packages.service";

export { LIMIT_KEYS, limitsSchema, type LimitsValues, limitText } from "../../shared/limits.schema";

/**
 * The trial page's sections (billing/trial-and-limits.md): the trial (on, days), its limits, and
 * its landing card. Pure; the same rules as the API's. A card shown on the landing is complete.
 */

export const MAX_DAYS = 365;
export const MAX_FEATURES = 12;
type Card = { name: Text; description: Text; headline: Text; features: Text[]; cta: Text };
type Text = { en: string; ar: string };

const text = (max: number, required: boolean) => {
  const base = z.string().trim().max(max, "validation.tooLong");
  return required ? base.min(1, "validation.required") : base;
};
export const trialSchema = z.object({
  enabled: z.boolean(),
  includesMarketing: z.boolean(),
  days: z
    .string()
    .trim()
    .refine(
      (value) => wholeNumber(value, 1, MAX_DAYS),
      `Use a whole number of days from 1 to ${String(MAX_DAYS)}.`,
    ),
});
export type TrialValues = z.infer<typeof trialSchema>;

/** The first save: the trial and its limits together. The card comes after, hidden until filled. */
export const setupSchema = trialSchema.extend({ limits: limitsSchema });
export type SetupValues = z.infer<typeof setupSchema>;

export const featureSchema = z.object({ en: text(120, true), ar: text(120, true) });

export const cardSchema = z
  .object({
    showOnLanding: z.boolean(),
    name: z.object({ en: text(40, false), ar: text(40, false) }),
    description: z.object({ en: text(200, false), ar: text(200, false) }),
    headline: z.object({ en: text(60, false), ar: text(60, false) }),
    features: z.array(featureSchema).max(MAX_FEATURES),
    cta: z.object({ en: text(40, false), ar: text(40, false) }),
  })
  .superRefine((value, ctx) => {
    if (!value.showOnLanding) return;
    for (const key of ["name", "description", "headline", "cta"] as const) {
      for (const lang of ["en", "ar"] as const) {
        if (value[key][lang] === "")
          ctx.addIssue({ code: "custom", path: [key, lang], message: "validation.required" });
      }
    }
    if (value.features.length === 0)
      ctx.addIssue({ code: "custom", path: ["features"], message: "Add at least one feature." });
  });
export type CardValues = z.infer<typeof cardSchema>;

const EMPTY_TEXT = { en: "", ar: "" };
export const EMPTY_CARD: Card = {
  name: EMPTY_TEXT,
  description: EMPTY_TEXT,
  headline: EMPTY_TEXT,
  features: [],
  cta: EMPTY_TEXT,
};

export const toTrialValues = (s: TrialSetting): TrialValues => ({
  enabled: s.enabled,
  includesMarketing: s.includesMarketing,
  days: String(s.days),
});
export const toLimitsValues = (s: TrialSetting): LimitsValues => limitsValuesOf(s.limits);
export const toCardValues = (s: TrialSetting): CardValues => {
  const card = s.card as unknown as Card;
  return {
    showOnLanding: s.showOnLanding,
    name: { ...card.name },
    description: { ...card.description },
    headline: { ...card.headline },
    features: card.features.map((f) => ({ ...f })),
    cta: { ...card.cta },
  };
};
export const EMPTY_SETUP: SetupValues = { enabled: false, includesMarketing: true, days: "", limits: EMPTY_LIMITS };

/** The whole setting to send: the saved one, with one section's values in place. */
export function toRequest(
  saved: TrialSetting | null,
  change: { trial?: TrialValues; limits?: LimitsValues; card?: CardValues },
): SetTrialSettingBody {
  const base: SetTrialSettingBody = saved
    ? {
        revision: saved.revision,
        enabled: saved.enabled,
        days: saved.days,
        limits: saved.limits,
        card: saved.card,
        showOnLanding: saved.showOnLanding,
        includesMarketing: saved.includesMarketing,
      }
    : {
        revision: 0,
        enabled: false,
        days: 1,
        limits: limitsRequest(EMPTY_SETUP.limits),
        card: EMPTY_CARD,
        showOnLanding: false,
      };
  const next = { ...base };
  if (change.trial)
    Object.assign(next, { enabled: change.trial.enabled, includesMarketing: change.trial.includesMarketing, days: Number(change.trial.days) });
  if (change.limits) next.limits = limitsRequest(change.limits);
  if (change.card) {
    const { showOnLanding, ...card } = change.card;
    Object.assign(next, { showOnLanding, card });
  }
  return next;
}

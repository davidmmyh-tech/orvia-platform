import { z } from "zod";
import type { SetTrialSettingBody, TrialSetting } from "../../shared/packages.service";

/**
 * The trial page's sections (billing/trial-and-limits.md): the trial (on, days), its limits, and
 * its landing card. Pure; the same rules as the API's. A card shown on the landing is complete.
 */

const MAX_LIMIT = 1_000_000;
export const MAX_DAYS = 365;
export const MAX_FEATURES = 12;
export const LIMIT_KEYS = ["users", "workspaces", "aiCredits"] as const;
type Limit = SetTrialSettingBody["limits"]["users"];
type Card = { name: Text; description: Text; headline: Text; features: Text[]; cta: Text };
type Text = { en: string; ar: string };

const text = (max: number, required: boolean) => {
  const base = z.string().trim().max(max, "validation.tooLong");
  return required ? base.min(1, "validation.required") : base;
};
const wholeNumber = (value: string, min: number, max: number) => /^\d{1,7}$/.test(value) && Number(value) >= min && Number(value) <= max;

export const trialSchema = z.object({
  enabled: z.boolean(),
  days: z.string().trim().refine((value) => wholeNumber(value, 1, MAX_DAYS), `Use a whole number of days from 1 to ${String(MAX_DAYS)}.`),
});
export type TrialValues = z.infer<typeof trialSchema>;

const limitField = z.object({ unlimited: z.boolean(), max: z.string().trim() }).superRefine((value, ctx) => {
  if (value.unlimited) return;
  if (!wholeNumber(value.max, 0, MAX_LIMIT)) ctx.addIssue({ code: "custom", path: ["max"], message: `Set a whole number from 0 to ${MAX_LIMIT.toLocaleString("en")}, or choose unlimited.` });
});
export const limitsSchema = z.object({ users: limitField, workspaces: limitField, aiCredits: limitField });
export type LimitsValues = z.infer<typeof limitsSchema>;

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
        if (value[key][lang] === "") ctx.addIssue({ code: "custom", path: [key, lang], message: "validation.required" });
      }
    }
    if (value.features.length === 0) ctx.addIssue({ code: "custom", path: ["features"], message: "Add at least one feature." });
  });
export type CardValues = z.infer<typeof cardSchema>;

const EMPTY_TEXT = { en: "", ar: "" };
export const EMPTY_CARD: Card = { name: EMPTY_TEXT, description: EMPTY_TEXT, headline: EMPTY_TEXT, features: [], cta: EMPTY_TEXT };

const limitValue = (limit: Limit) => ({ unlimited: limit.unlimited, max: limit.unlimited || limit.max === null ? "" : String(limit.max) });
const toLimit = (value: { unlimited: boolean; max: string }): Limit => (value.unlimited ? { unlimited: true, max: null } : { unlimited: false, max: Number(value.max) });

export const toTrialValues = (s: TrialSetting): TrialValues => ({ enabled: s.enabled, days: String(s.days) });
export const toLimitsValues = (s: TrialSetting): LimitsValues => ({ users: limitValue(s.limits.users), workspaces: limitValue(s.limits.workspaces), aiCredits: limitValue(s.limits.aiCredits) });
export const toCardValues = (s: TrialSetting): CardValues => {
  const card = s.card as unknown as Card;
  return { showOnLanding: s.showOnLanding, name: { ...card.name }, description: { ...card.description }, headline: { ...card.headline }, features: card.features.map((f) => ({ ...f })), cta: { ...card.cta } };
};
export const EMPTY_SETUP: SetupValues = { enabled: false, days: "", limits: { users: { unlimited: false, max: "" }, workspaces: { unlimited: false, max: "" }, aiCredits: { unlimited: false, max: "" } } };

const limitsRequest = (values: LimitsValues): SetTrialSettingBody["limits"] => ({ users: toLimit(values.users), workspaces: toLimit(values.workspaces), aiCredits: toLimit(values.aiCredits) });

/** The whole setting to send: the saved one, with one section's values in place. */
export function toRequest(saved: TrialSetting | null, change: { trial?: TrialValues; limits?: LimitsValues; card?: CardValues }): SetTrialSettingBody {
  const base: SetTrialSettingBody = saved
    ? { revision: saved.revision, enabled: saved.enabled, days: saved.days, limits: saved.limits, card: saved.card, showOnLanding: saved.showOnLanding }
    : { revision: 0, enabled: false, days: 1, limits: limitsRequest(EMPTY_SETUP.limits), card: EMPTY_CARD, showOnLanding: false };
  const next = { ...base };
  if (change.trial) Object.assign(next, { enabled: change.trial.enabled, days: Number(change.trial.days) });
  if (change.limits) next.limits = limitsRequest(change.limits);
  if (change.card) {
    const { showOnLanding, ...card } = change.card;
    Object.assign(next, { showOnLanding, card });
  }
  return next;
}

/** How a limit reads in the locked summary. */
export const limitText = (limit: Limit): string => (limit.unlimited ? "Unlimited" : (limit.max ?? 0).toLocaleString("en"));

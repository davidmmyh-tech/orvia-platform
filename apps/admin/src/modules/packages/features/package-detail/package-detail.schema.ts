import { z } from "zod";
import type {
  Limit,
  Limits,
  Package,
  PackageCard,
  Rollover,
  UpdatePackageBody,
} from "../../shared/packages.service";

/**
 * The package page's sections: details, limits with AI credits, and the landing card. Pure; the same rules as
 * the API's. A draft may leave things empty; an active package must stay complete.
 */

const MAX = 1_000_000;
/** Mirrors the API's MAX_CUSTOM_DESIGNS (package-rules.ts). */
export const MAX_CUSTOM_DESIGNS = 10;
export const LIMIT_KEYS = ["users", "workspaces", "aiCredits", "storageMb"] as const;
type LimitKey = (typeof LIMIT_KEYS)[number];

const text = (max: number, required: boolean) => {
  const base = z.string().trim().max(max, "validation.tooLong");
  return required ? base.min(1, "validation.required") : base;
};

export const detailsSchema = (complete: boolean) =>
  z.object({
    name: z.object({ en: text(40, complete), ar: text(40, complete) }),
    description: z.object({ en: text(200, complete), ar: text(200, complete) }),
  });
export type DetailsValues = z.infer<ReturnType<typeof detailsSchema>>;

const wholeNumber = (text: string) => /^\d{1,7}$/.test(text) && Number(text) <= MAX;

const limitField = (complete: boolean) =>
  z.object({ unlimited: z.boolean(), max: z.string().trim() }).superRefine((value, ctx) => {
    if (value.unlimited) return;
    if (value.max === "") {
      if (complete)
        ctx.addIssue({
          code: "custom",
          path: ["max"],
          message: "Set a number, or choose unlimited.",
        });
      return;
    }
    if (!wholeNumber(value.max))
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: `Use a whole number from 0 to ${MAX.toLocaleString("en")}.`,
      });
  });

export const limitsSchema = (complete: boolean) =>
  z
    .object({
      users: limitField(complete),
      workspaces: limitField(complete),
      aiCredits: limitField(complete),
      storageMb: limitField(complete),
      rollover: z.object({ enabled: z.boolean(), cap: z.string().trim() }),
      includesMarketing: z.boolean(),
      includesOwnDomain: z.boolean(),
      // Mirrors the API's bounds on a version's websitesCovered (0 to its MAX_LIMIT).
      websitesCovered: z
        .string()
        .trim()
        .refine(wholeNumber, `Use a whole number from 0 to ${MAX.toLocaleString("en")}.`),
      customDesigns: z
        .string()
        .trim()
        .refine((value) => /^\d+$/.test(value) && Number(value) <= MAX_CUSTOM_DESIGNS, `Use a whole number from 0 to ${MAX_CUSTOM_DESIGNS}.`),
    })
    .superRefine((value, ctx) => {
      if (!value.rollover.enabled) return;
      if (value.aiCredits.unlimited)
        ctx.addIssue({
          code: "custom",
          path: ["rollover", "enabled"],
          message: "Unlimited credits have nothing to roll over.",
        });
      if (!wholeNumber(value.rollover.cap) || Number(value.rollover.cap) < 1) {
        ctx.addIssue({
          code: "custom",
          path: ["rollover", "cap"],
          message: `Use a whole number from 1 to ${MAX.toLocaleString("en")}.`,
        });
      }
    });
export type LimitsValues = z.infer<ReturnType<typeof limitsSchema>>;

export const toDetailsValues = (pkg: Package): DetailsValues => ({
  name: { ...pkg.name },
  description: { ...pkg.description },
});

const limitValue = (limit: Limit | null) => ({
  unlimited: limit?.unlimited ?? false,
  max: limit && !limit.unlimited && limit.max !== null ? String(limit.max) : "",
});

export const toLimitsValues = (pkg: Package): LimitsValues => ({
  users: limitValue(pkg.limits.users),
  workspaces: limitValue(pkg.limits.workspaces),
  aiCredits: limitValue(pkg.limits.aiCredits),
  storageMb: limitValue(pkg.limits.storageMb),
  rollover: {
    enabled: pkg.rollover.enabled,
    cap: pkg.rollover.cap === null ? "" : String(pkg.rollover.cap),
  },
  websitesCovered: String(pkg.websitesCovered),
  includesMarketing: pkg.includesMarketing,
  includesOwnDomain: pkg.includesOwnDomain,
  customDesigns: String(pkg.customDesigns),
});

/** An empty number is "not set yet" (drafts only). */
const toLimit = (value: { unlimited: boolean; max: string }): Limit | null =>
  value.unlimited
    ? { unlimited: true, max: null }
    : value.max === ""
      ? null
      : { unlimited: false, max: Number(value.max) };

export function toLimitsRequest(
  values: LimitsValues,
): Pick<UpdatePackageBody, "limits" | "rollover" | "websitesCovered" | "includesMarketing" | "includesOwnDomain" | "customDesigns"> {
  const limits = Object.fromEntries(
    LIMIT_KEYS.map((key: LimitKey) => [key, toLimit(values[key])]),
  ) as unknown as Limits;
  const rollover: Rollover = values.rollover.enabled
    ? { enabled: true, cap: Number(values.rollover.cap) }
    : { enabled: false, cap: null };
  return { limits, rollover, websitesCovered: Number(values.websitesCovered), includesMarketing: values.includesMarketing, includesOwnDomain: values.includesOwnDomain, customDesigns: Number(values.customDesigns) };
}

/** One feature line: both languages, always (an empty line has no place on the card). */
export const featureSchema = z.object({ en: text(120, true), ar: text(120, true) });

export const MAX_FEATURES = 12;

export const cardSchema = (complete: boolean) =>
  z.object({
    features: complete
      ? z.array(featureSchema).min(1, "Add at least one feature.").max(MAX_FEATURES)
      : z.array(featureSchema).max(MAX_FEATURES),
    cta: z.object({ en: text(40, complete), ar: text(40, complete) }),
    highlighted: z.boolean(),
  });
export type CardValues = z.infer<ReturnType<typeof cardSchema>>;

export const toCardValues = (pkg: Package): CardValues => ({
  features: pkg.card.features.map((feature) => ({ ...feature })),
  cta: { ...pkg.card.cta },
  highlighted: pkg.card.highlighted,
});

export const toCardRequest = (values: CardValues): PackageCard => values;

/** How a limit reads in the locked summary. */
export function limitText(limit: Limit | null): string {
  if (limit === null) return "Not set";
  return limit.unlimited ? "Unlimited" : (limit.max ?? 0).toLocaleString("en");
}

import type { PricingText } from "@orvistra/content/billing";
import { z } from "zod";

/**
 * The landing pricing section's own text. Pure. Live once saved, so every field is filled in
 * both languages (the API checks again with the same shape from @orvistra/content).
 */

const text = (max: number) =>
  z.string().trim().min(1, "validation.required").max(max, "validation.tooLong");
const localized = (max: number) => z.object({ en: text(max), ar: text(max) });
const period = z.object({ label: localized(40), suffix: localized(40) });
const limit = z.object({ limited: localized(80), unlimited: localized(80) });

export const pricingTextSchema = z.object({
  text: z.object({
    title: localized(120),
    subtitle: localized(400),
    badge: localized(40),
    switchLabels: z.object({ period: localized(40) }),
    periods: z.object({ month_1: period, month_3: period, month_6: period, month_12: period }),
    saving: localized(60),
    storage: z.object({ limited: localized(60), unlimited: localized(60) }),
    includes: z.object({ marketing: localized(80), website: localized(80), ownDomain: localized(80), customDesigns: localized(80) }),
    limits: z.object({ users: limit, workspaces: limit, credits: limit, rollover: localized(80) }),
  }),
});
export type PricingTextValues = z.infer<typeof pricingTextSchema>;

/** A localized field of the text, by its path under `text`. */
export type TextField = { path: string; label: string; long?: boolean; hint?: string };
export type TextSection = { id: string; title: string; fields: TextField[] };

const periodFields = (key: string, name: string): TextField[] => [
  { path: `periods.${key}.label`, label: `${name}: switch` },
  {
    path: `periods.${key}.suffix`,
    label: `${name}: after the price`,
    hint: "For example “/ month”.",
  },
];

/** The page's sections, one open at a time. */
export const TEXT_SECTIONS: TextSection[] = [
  {
    id: "heading",
    title: "Heading",
    fields: [
      { path: "title", label: "Title" },
      { path: "subtitle", label: "Subtitle", long: true },
      { path: "badge", label: "Badge", hint: "On the packages marked most popular." },
    ],
  },
  {
    id: "switches",
    title: "Period switch",
    fields: [
      { path: "switchLabels.period", label: "Period switch name", hint: "Read by screen readers." },
    ],
  },
  {
    id: "periods",
    title: "Billing periods",
    fields: [
      ...periodFields("month_1", "1 month"),
      ...periodFields("month_3", "3 months"),
      ...periodFields("month_6", "6 months"),
      ...periodFields("month_12", "12 months"),
    ],
  },
  {
    id: "saving",
    title: "Saving",
    fields: [
      {
        path: "saving",
        label: "Saving line",
        hint: "Shown on longer periods. {percent} and {amount} are filled in, for example “Save {percent}% · {amount}”.",
      },
    ],
  },
  {
    id: "includes",
    title: "What a package includes",
    fields: [
      { path: "includes.marketing", label: "Marketing line", hint: "Shown on a card whose package includes the marketing team, for example “Your marketing team and social posting”." },
      { path: "includes.website", label: "Websites line", hint: "Shown on a card whose package covers websites. {count} is filled in, for example “Store websites included: {count}”." },
      { path: "includes.ownDomain", label: "Own domain line", hint: "Shown on a card whose package lets a store open at the merchant's own domain, for example “Your store at your own domain”." },
      { path: "includes.customDesigns", label: "Free custom designs line", hint: "Shown on a card whose package gives free custom designs. {count} is filled in, for example “Free custom designs: {count}”." },
    ],
  },
  {
    id: "limits",
    title: "People, workspaces and AI credits",
    fields: [
      { path: "limits.users.limited", label: "People line", hint: "Shown on every card, written from the package's limit. {count} is filled in, for example “Team members: {count}”." },
      { path: "limits.users.unlimited", label: "People line, unlimited" },
      { path: "limits.workspaces.limited", label: "Workspaces line", hint: "{count} is filled in, for example “Workspaces: {count}”." },
      { path: "limits.workspaces.unlimited", label: "Workspaces line, unlimited" },
      { path: "limits.credits.limited", label: "AI credits line", hint: "The package's monthly AI credits. {count} is filled in, for example “AI credits each month: {count}”." },
      { path: "limits.credits.unlimited", label: "AI credits line, unlimited" },
      { path: "limits.rollover", label: "Rollover line", hint: "Shown on a card whose package carries unused credits over. {count} is the cap, for example “Unused credits carry over, up to {count}”." },
    ],
  },
  {
    id: "storage",
    title: "Storage",
    fields: [
      {
        path: "storage.limited",
        label: "Storage line",
        hint: "Written on every card from the package's storage limit. {size} is filled in with its unit, for example “{size} of storage” reads “5 GB of storage”.",
      },
      { path: "storage.unlimited", label: "Storage line, unlimited", hint: "For a package with unlimited storage." },
    ],
  },
];

/** A field's two languages, read from the text by path. */
export function textAt(text: PricingText, path: string): { en: string; ar: string } {
  return path
    .split(".")
    .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], text) as {
    en: string;
    ar: string;
  };
}

export const toPricingTextValues = (text: PricingText): PricingTextValues => ({
  text: structuredClone(text),
});

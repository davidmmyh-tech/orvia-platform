/** A page's settings form. Mirrors the API's `PAGE_LIMITS` and its address rule (`core/pages/domain/page-rules.ts`); the API checks again, and alone knows which addresses are taken. */
import type { Language } from "@orvistra/templates";
import { z } from "zod";
import type { StorePage, StorePageChanges } from "../../shared/pages.service";

export const PAGE_TITLE_MAX = 80;
export const PAGE_DESCRIPTION_MAX = 200;
const SLUG_MAX = 60;

const text = (max: number) =>
  z.object({
    en: z.string().trim().max(max, { error: "validation.tooLong" }),
    ar: z.string().trim().max(max, { error: "validation.tooLong" }),
  });

/** The title is needed in the store's default language: it is the page's name in the menu and in a search engine. */
export const pageSettingsSchema = (defaultLanguage: Language) =>
  z.object({
    title: text(PAGE_TITLE_MAX).refine((title) => title[defaultLanguage] !== "", {
      path: [defaultLanguage],
      error: "validation.required",
    }),
    description: text(PAGE_DESCRIPTION_MAX),
    slug: z
      .string()
      .trim()
      .max(SLUG_MAX, { error: "validation.tooLong" })
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: "pages.slug.invalid" }),
    inMenu: z.boolean(),
    listed: z.boolean(),
  });
export type PageSettingsValues = z.infer<ReturnType<typeof pageSettingsSchema>>;

export const pageSettingsValues = (page: StorePage): PageSettingsValues => ({
  title: { ...page.title },
  description: { ...page.description },
  slug: page.slug,
  inMenu: page.inMenu,
  listed: page.listed,
});

/** An address that is fixed is not sent: the API would refuse it even unchanged. */
export const toPageChanges = (
  { slug, ...values }: PageSettingsValues,
  slugOpen: boolean,
): StorePageChanges => ({ ...values, ...(slugOpen ? { slug } : {}) });

export const API_RULES: Record<string, string> = {
  taken: "pages.slug.taken",
  invalid: "pages.slug.invalid",
  fixed: "pages.slug.fixed",
  too_many: "pages.menu.full",
  required: "validation.required",
  required_while_published: "validation.required",
};

import { z } from "zod";

/**
 * The pages every store has, whatever its template (plan 10, "The template model"): the platform
 * owns the list and their addresses, a template supplies their markup. Commerce pages join with
 * their stages.
 */
export const POLICY_KEYS = ["returns", "shipping", "privacy", "terms"] as const;
export type PolicyKey = (typeof POLICY_KEYS)[number];

export const PAGE_KEYS = ["home", "about", "contact", ...POLICY_KEYS] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

const PATHS: Record<PageKey, string> = {
  home: "/",
  about: "/about",
  contact: "/contact",
  returns: "/policies/returns",
  shipping: "/policies/shipping",
  privacy: "/policies/privacy",
  terms: "/policies/terms",
};

export const pagePath = (page: PageKey): string => PATHS[page];

/** The page at a path inside a store, or null: the store then answers "not found" (404). */
export function pageOfPath(pathname: string): PageKey | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PAGE_KEYS.find((page) => PATHS[page] === (path || "/")) ?? null;
}

export const isPolicy = (page: PageKey): page is PolicyKey => (POLICY_KEYS as readonly string[]).includes(page);

/**
 * Where a button or a link leads (plan 10 shared rules, "Links in content"): one of the store's
 * own pages, or an address that is `https`, `mailto` or `tel`. Never free text in an `href`.
 */
export const LINK_URL_MAX = 500;
const SAFE_URL = /^(https:\/\/|mailto:|tel:)\S+$/i;
export const linkSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("page"), page: z.enum(PAGE_KEYS) }),
  z.object({ kind: z.literal("url"), url: z.string().trim().max(LINK_URL_MAX).regex(SAFE_URL) }),
]);
export type Link = z.infer<typeof linkSchema>;

export const toPage = (page: PageKey): Link => ({ kind: "page", page });

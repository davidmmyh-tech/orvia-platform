import { contact, privacy, refund, terms } from "./legal.ts";
import type { ContentByKey } from "./schemas.ts";

/**
 * The content in this repo, by entry key. It seeds the CMS database once
 * (`content:seed`), and the landing uses it when CMS_API_URL is not set.
 * The home page's own words are not CMS content: they are code in apps/landing/copy.
 */
export const localContent: ContentByKey = {
  contact,
  "legal.privacy": privacy,
  "legal.terms": terms,
  "legal.refund": refund,
};

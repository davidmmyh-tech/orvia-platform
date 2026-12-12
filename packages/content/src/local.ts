import { landingContent } from "./landing.ts";
import { contact, privacy, terms } from "./legal.ts";
import type { ContentByKey } from "./schemas.ts";

/**
 * The content in this repo, by entry key. It seeds the CMS database once
 * (`content:seed`), and the landing build uses it when CMS_API_URL is not set.
 */
export const localContent: ContentByKey = {
  landing: landingContent,
  contact,
  "legal.privacy": privacy,
  "legal.terms": terms,
};

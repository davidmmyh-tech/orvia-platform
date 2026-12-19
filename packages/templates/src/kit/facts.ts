import type { Language } from "./localized.ts";

/**
 * What is true of a store whatever it looks like (plan 10, "The template model"): the platform
 * owns these, reads them from where they already live (the brief, the brand kit, the store) and
 * hands them to the template. A template never stores a copy.
 */
export const COLOR_ROLES = ["main", "accent", "background", "text"] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

export interface StoreFacts {
  /** The brand's name as the brief says it, or the workspace's name. */
  name: string;
  /** What the business sells, in the brief's own words. Null until the brief says. */
  offer: string | null;
  /** The logo files' ids (the main one, and the one for dark backgrounds). */
  logo: { main: string | null; dark: string | null };
  /** The brand kit's colour for each role, `#RRGGBB`. Null where the kit has none. */
  colors: Record<ColorRole, string | null>;
  /** The brand kit's fonts by name. */
  fonts: { heading: string | null; body: string | null };
  /** Where the business is found, from the brief. */
  channels: Array<{ channel: string; handle: string }>;
  /** ISO 3166-1 alpha-2. */
  country: string;
  languages: Language[];
  defaultLanguage: Language;
}

/** A picture a page may show: only what the API listed for this store can be asked for. */
export interface PictureFacts {
  width: number | null;
  height: number | null;
  /** Its public copies, on a public store once they are made: `{width}.webp` at each width, and for the main logo its icons and share picture. */
  copies?: { version: string; names: string[] } | null;
}

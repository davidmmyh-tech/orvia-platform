import { FONT_CHOICES } from "@/modules/core/brand/brand.module";
import { firstJsonObject } from "@/modules/core/brief/brief.module";

/**
 * Fonts suggested from the logo (docs/features/brand-assets.md): what the model that looks at the
 * logo is asked, and how its answer becomes two names of the brand's own list. Pure.
 */

/** The action's name in the ledger, the AI call records and the admin's numbers. */
export const LOGO_FONTS_ACTION = "brand.fonts_from_logo";
/** The role of the team that looks. */
export const LOGO_FONTS_ROLE = "designer";
export const LOGO_FONTS_MAX_TOKENS = 80;

export const LOGO_FONTS_SYSTEM = [
  "You are a brand designer. You are shown a business's logo.",
  "Choose the two web fonts that suit it best, only from this list, written exactly as here:",
  FONT_CHOICES.join(", "),
  "\"heading\": the font closest in character to the logo's own lettering (its weight, its width, round or angular, plain or calligraphic). When the logo has no lettering, the font that best matches the character of its shapes.",
  "\"body\": a plain, very readable font from the list that sits well beside the heading font. It may be the same font.",
  'Answer with JSON only, nothing before or after it: {"heading": "<name>", "body": "<name>"}',
].join("\n");
/** The turn sent with the picture. */
export const LOGO_FONTS_ASK = "This is the logo. Which two fonts?";

export interface FontSuggestion {
  heading: string | null;
  body: string | null;
}

const choice = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const asked = value.trim().toLowerCase();
  return FONT_CHOICES.find((font) => font.toLowerCase() === asked) ?? null;
};

/** The two names in a model's answer, each kept only when it is a font of the list. Null: neither is. */
export function fontsFrom(answer: string): FontSuggestion | null {
  const json = firstJsonObject(answer);
  if (!json) return null;
  const heading = choice(json.heading);
  const body = choice(json.body);
  return heading || body ? { heading, body } : null;
}

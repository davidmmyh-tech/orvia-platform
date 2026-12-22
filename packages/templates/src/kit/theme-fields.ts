import type { Field, SettingNote } from "./fields.ts";

/**
 * The look (`themeSchema`) as the editor shows it and as the fill action is told about it: the
 * same settings in every template that takes the store's colours, fonts and corners. Their group
 * is `look`, which the template names.
 */
const brandHint = { en: "Empty: your brand kit's.", ar: "لو فاضي: من هوية علامتك." };
export const themeFields: Field[] = [
  { path: "theme.colors.main", kind: "color", group: "look", label: { en: "Main colour", ar: "اللون الأساسي" }, hint: brandHint },
  { path: "theme.colors.accent", kind: "color", group: "look", label: { en: "Accent colour", ar: "لون التمييز" }, hint: { en: "Empty: your brand kit's, or the main colour.", ar: "لو فاضي: من هوية علامتك، أو اللون الأساسي." } },
  { path: "theme.colors.background", kind: "color", group: "look", label: { en: "Background", ar: "الخلفية" }, hint: brandHint },
  { path: "theme.colors.text", kind: "color", group: "look", label: { en: "Text colour", ar: "لون النص" }, hint: brandHint },
  { path: "theme.headingFont", kind: "font", group: "look", label: { en: "Headings font", ar: "خط العناوين" }, hint: brandHint },
  { path: "theme.bodyFont", kind: "font", group: "look", label: { en: "Text font", ar: "خط النص" }, hint: brandHint },
  {
    path: "theme.corners",
    kind: "choice",
    group: "look",
    label: { en: "Corners", ar: "الزوايا" },
    options: [
      { value: "sharp", label: { en: "Sharp", ar: "حادة" } },
      { value: "soft", label: { en: "Soft", ar: "ناعمة" } },
      { value: "round", label: { en: "Round", ar: "مدوّرة" } },
    ],
  },
];

/**
 * The look is the Web designer's to work out from the brand kit (decided 2026-12-22): it chooses
 * among the brand's own colours and fonts, and makes up one only where the kit has none. null
 * keeps the brand kit's own, which then follows the kit when it changes.
 */
const color = (purpose: string, style: string): SettingNote => ({ purpose, source: "designer", style: `${style} A hex code such as "#1F3B4D", or null to keep the brand kit's own colour for it. Use the brand kit's colours; make one up only when the kit has none that fits.` });
const font = (purpose: string, style: string): SettingNote => ({ purpose, source: "designer", style: `${style} One of the listed fonts, or null to keep the brand kit's own. Every font listed writes both Arabic and English.` });
export const themeNotes: Record<string, SettingNote> = {
  "theme.colors.main": color("The colour of buttons and links.", "The brand's strongest colour. It must stand out clearly on the background."),
  "theme.colors.accent": color("A second colour for small marks: the announcement line, a highlight's number.", "A colour of the brand that goes with the main one."),
  "theme.colors.background": color("The page's background.", "Usually white or a very light tint of a brand colour, so products and photos stand out."),
  "theme.colors.text": color("The colour of text on the background.", "Dark on a light background, light on a dark one: it must be easy to read (contrast of at least 4.5 to 1)."),
  "theme.headingFont": font("The font of titles.", "May carry the brand's character."),
  "theme.bodyFont": font("The font of running text.", "Plain and easy to read at small sizes."),
  "theme.corners": { purpose: "How rounded buttons, pictures and cards are.", source: "designer", style: "Sharp for formal and luxury brands, round for playful ones, soft otherwise." },
};

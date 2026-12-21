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

const look = (purpose: string): SettingNote => ({ purpose, source: "brand", style: "Leave empty unless the brand kit has no value for it." });
export const themeNotes: Record<string, SettingNote> = {
  "theme.colors.main": look("The colour of buttons and links."),
  "theme.colors.accent": look("A second colour for small marks: the announcement line, a highlight's number."),
  "theme.colors.background": look("The page's background."),
  "theme.colors.text": look("The colour of text on the background."),
  "theme.headingFont": look("The font of titles."),
  "theme.bodyFont": look("The font of running text."),
  "theme.corners": { purpose: "How rounded buttons, pictures and cards are.", source: "brand", style: "Sharp for formal and luxury brands, round for playful ones, soft otherwise." },
};

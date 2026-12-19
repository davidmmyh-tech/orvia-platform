import { z } from "zod";
import { COLOR_ROLES, type ColorRole, type StoreFacts } from "./facts.ts";

/**
 * A store's look (plan 10, stage 5, Theme): the merchant's own colours and fonts, handed to the
 * page as CSS variables. Never Orvistra's brand tokens. Pure.
 */
export const HEX = /^#[0-9A-F]{6}$/;
/** A colour setting: `#RRGGBB` in upper case, or null for "the brand kit's". */
export const colorSetting = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.string().regex(HEX))
  .nullable()
  .default(null);

export const CORNERS = ["sharp", "soft", "round"] as const;
export type Corners = (typeof CORNERS)[number];
const RADIUS: Record<Corners, string> = { sharp: "0px", soft: "0.5rem", round: "1.25rem" };

export const themeSchema = z
  .object({
    colors: z.object({ main: colorSetting, accent: colorSetting, background: colorSetting, text: colorSetting }).prefault({}),
    /** A font's name from the platform's list, or null for the brand kit's. */
    headingFont: z.string().trim().max(60).nullable().default(null),
    bodyFont: z.string().trim().max(60).nullable().default(null),
    corners: z.enum(CORNERS).default("soft"),
  })
  .prefault({});
export type ThemeSettings = z.infer<typeof themeSchema>;

/** A store with no colours at all is black on white. */
export const NEUTRAL: Record<ColorRole, string> = { main: "#1F1F1F", accent: "#1F1F1F", background: "#FFFFFF", text: "#1F1F1F" };

const channel = (hex: string, at: number): number => {
  const value = parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
/** Relative luminance, 0 (black) to 1 (white), as WCAG defines it. */
export const luminance = (hex: string): number => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
/** WCAG contrast ratio of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
/** The text colour that reads on a filled area: near-black or white, whichever contrasts more. */
export const readableOn = (hex: string): string => (contrast(hex, "#FFFFFF") >= contrast(hex, "#111111") ? "#FFFFFF" : "#111111");

/** The least contrast running text needs on its background, and what a link or a large mark needs (WCAG AA). */
export const TEXT_CONTRAST = 4.5;
export const MARK_CONTRAST = 3;

export interface ResolvedTheme {
  /** As they are drawn: `text` is replaced by one that reads when the chosen one does not. */
  colors: Record<ColorRole, string>;
  /** The colour of a link in running text: the main colour where it reads on the background, else the text's. */
  link: string;
  onMain: string;
  onAccent: string;
  headingFont: string | null;
  bodyFont: string | null;
  corners: Corners;
}

/** The setting where the merchant chose one, else the brand kit's, else neutral. An accent nobody chose is the main colour. */
export function resolveTheme(theme: ThemeSettings, facts: Pick<StoreFacts, "colors" | "fonts">): ResolvedTheme {
  const pick = (role: ColorRole): string | null => theme.colors[role] ?? facts.colors[role];
  const colors = Object.fromEntries(COLOR_ROLES.map((role) => [role, pick(role) ?? NEUTRAL[role]])) as Record<ColorRole, string>;
  if (!pick("accent")) colors.accent = colors.main;
  // A page is never unreadable because of a choice of colours: the checks say so in the editor, and the page reads anyway.
  if (contrast(colors.text, colors.background) < TEXT_CONTRAST) colors.text = readableOn(colors.background);
  return {
    colors,
    link: contrast(colors.main, colors.background) >= MARK_CONTRAST ? colors.main : colors.text,
    onMain: readableOn(colors.main),
    onAccent: readableOn(colors.accent),
    headingFont: theme.headingFont ?? facts.fonts.heading,
    bodyFont: theme.bodyFont ?? facts.fonts.body,
    corners: theme.corners,
  };
}

/** What the editor says about a colour that is hard to read, under the setting it is about. Never a refusal: the page is drawn readable. */
export const THEME_CHECK_RULES = ["text_hard_to_read", "main_hard_to_see"] as const;
export type ThemeCheckRule = (typeof THEME_CHECK_RULES)[number];

export function themeChecks(theme: ThemeSettings, facts: Pick<StoreFacts, "colors" | "fonts">): Array<{ path: string; rule: ThemeCheckRule }> {
  const pick = (role: ColorRole): string => theme.colors[role] ?? facts.colors[role] ?? NEUTRAL[role];
  const found: Array<{ path: string; rule: ThemeCheckRule }> = [];
  if (contrast(pick("text"), pick("background")) < TEXT_CONTRAST) found.push({ path: "theme.colors.text", rule: "text_hard_to_read" });
  if (contrast(pick("main"), pick("background")) < MARK_CONTRAST) found.push({ path: "theme.colors.main", rule: "main_hard_to_see" });
  return found;
}

const SYSTEM_FONTS = 'ui-sans-serif, system-ui, "Segoe UI", Tahoma, sans-serif';
/** A font's name inside a CSS value: letters, digits and spaces only, so a name can never close the value. */
const fontStack = (name: string | null): string => (name && /^[A-Za-z0-9 ]+$/.test(name) ? `"${name}", ${SYSTEM_FONTS}` : SYSTEM_FONTS);

/** The variables `theme.css` reads. Set on the element that wraps a store's page. */
export function themeVars(theme: ResolvedTheme): Record<`--s-${string}`, string> {
  return {
    "--s-bg": theme.colors.background,
    "--s-ink": theme.colors.text,
    "--s-main": theme.colors.main,
    "--s-link": theme.link,
    "--s-on-main": theme.onMain,
    "--s-accent": theme.colors.accent,
    "--s-on-accent": theme.onAccent,
    "--s-font-heading": fontStack(theme.headingFont),
    "--s-font-body": fontStack(theme.bodyFont),
    "--s-radius": RADIUS[theme.corners],
  };
}

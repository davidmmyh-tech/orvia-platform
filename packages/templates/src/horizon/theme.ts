import type { StoreFacts } from "../kit/facts.ts";
import { HEX, type ResolvedTheme, resolveTheme, type ThemeSettings, themeChecks } from "../kit/theme.ts";

/**
 * Horizon's look (docs/features/sites/templates.md, "Horizon"): the store's own colours and fonts,
 * on a night background unless the merchant chose one. The night is the brand's main colour
 * mixed into near-black, so every store's night is its own; its text is a light grey. A merchant
 * who sets a background gets their own, with the brand kit's text, read as every store's is.
 * Pure: the page, the platform's own pages around it and the editor's checks all read this one.
 */

/** The dark the night is mixed into, and the share of the main colour in it. */
const DEEP = "#07080C";
const MAIN_SHARE = 0.12;
/** The text on the night: a light grey, never pure white, so a long text is calm to read. */
export const NIGHT_TEXT = "#E6E8EE";

/** Two `#RRGGBB` colours mixed: `share` of `a` in `b`. */
function mix(a: string, b: string, share: number): string {
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  const parts = [1, 3, 5].map((at) => Math.round(channel(a, at) * share + channel(b, at) * (1 - share)));
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** The store's night background: its main colour (the merchant's, else the brand kit's) deep in the dark; plain dark with none. */
export function nightOf(main: string | null): string {
  return main && HEX.test(main) ? mix(main, DEEP, MAIN_SHARE) : DEEP;
}

/** The colours as Horizon fills them in before the platform resolves them: the night where no background was chosen. */
export function horizonColors(theme: ThemeSettings, facts: Pick<StoreFacts, "colors">): ThemeSettings {
  if (theme.colors.background) return theme;
  const background = nightOf(theme.colors.main ?? facts.colors.main);
  return { ...theme, colors: { ...theme.colors, background, text: theme.colors.text ?? NIGHT_TEXT } };
}

export const horizonTheme = (theme: ThemeSettings, facts: Pick<StoreFacts, "colors" | "fonts">): ResolvedTheme => resolveTheme(horizonColors(theme, facts), facts);
export const horizonChecks = (theme: ThemeSettings, facts: Pick<StoreFacts, "colors" | "fonts">) => themeChecks(horizonColors(theme, facts), facts);

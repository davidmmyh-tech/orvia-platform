import type { StoreFacts } from "./facts.ts";
import { contrast, HEX, TEXT_CONTRAST, type ThemeSettings } from "./theme.ts";

/**
 * A night background, for the templates drawn in the dark (Horizon, Premiere): the store's own
 * main colour mixed into near-black, so every store's night is its own, with light grey text. A
 * merchant who sets a background gets their own, with the brand kit's text, read as every
 * store's is. Pure: the page, the platform's own pages around it and the editor's checks all read it.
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

/** The colours as a night template fills them in before the platform resolves them: the night where no background was chosen. */
export function nightColors(theme: ThemeSettings, facts: Pick<StoreFacts, "colors">): ThemeSettings {
  if (theme.colors.background) return theme;
  const background = nightOf(theme.colors.main ?? facts.colors.main);
  return { ...theme, colors: { ...theme.colors, background, text: theme.colors.text ?? NIGHT_TEXT } };
}

/**
 * The night with the main colour lit: one too dark to be read on it (a deep plum, a navy) is
 * brought up toward the light, no further than it must be, so a button and a link keep the
 * brand's hue and stand out. With no main colour it is the light itself. On a background the
 * merchant set, nothing is changed.
 */
export function litNightColors(theme: ThemeSettings, facts: Pick<StoreFacts, "colors">): ThemeSettings {
  const night = nightColors(theme, facts);
  if (theme.colors.background) return night;
  const main = theme.colors.main ?? facts.colors.main;
  let lit = main && HEX.test(main) ? main : NIGHT_TEXT;
  for (let share = 0.95; contrast(lit, night.colors.background!) < TEXT_CONTRAST; share -= 0.05) lit = mix(main!, NIGHT_TEXT, share);
  return { ...night, colors: { ...night.colors, main: lit } };
}

import type { BrandColorRole } from "@/generated/prisma/enums";

/**
 * Rules for a workspace's colours and fonts (docs/features/brand-assets.md). Pure: no database.
 */

/** In the order they are shown and written into the brief. */
export const COLOR_ROLES = ["main", "accent", "background", "text", "other"] as const satisfies readonly BrandColorRole[];

export const BRAND_CAPS = {
  colorName: 40,
  fontName: 60,
  /** Not a product limit (colours have none): a guard far above any real palette. */
  colors: 500,
  /** Colours with a role written into the brief; the rest are counted, to keep every call short. */
  compiledColors: 12,
} as const;

/**
 * Web fonts that cover both Arabic and English, offered by name. A person can also type another
 * font's name. Font files are never uploaded.
 */
export const FONT_CHOICES = [
  "Almarai",
  "Amiri",
  "Cairo",
  "Changa",
  "El Messiri",
  "IBM Plex Sans Arabic",
  "Markazi Text",
  "Noto Kufi Arabic",
  "Noto Naskh Arabic",
  "Noto Sans Arabic",
  "Readex Pro",
  "Reem Kufi",
  "Rubik",
  "Tajawal",
] as const;

/** `#RRGGBB` in upper case from `#rgb`, `rgb`, `#rrggbb` or `rrggbb`; null when it is not a colour. */
export function normalizeHex(input: string): string | null {
  const value = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(value)) return `#${[...value].map((c) => c + c).join("")}`.toUpperCase();
  if (/^[0-9a-fA-F]{6}$/.test(value)) return `#${value}`.toUpperCase();
  return null;
}

/** A short text on one line, or null when empty. */
export function cleanText(input: string | null | undefined): string | null {
  const value = (input ?? "").replace(/\s+/g, " ").trim();
  return value === "" ? null : value;
}

export interface BrandColorFacts {
  hex: string;
  name: string | null;
  role: BrandColorRole | null;
}

/** What the brief carries of the brand: the colours that have a role, and the fonts by name. */
export interface BrandFacts {
  colors: BrandColorFacts[];
  headingFont: string | null;
  bodyFont: string | null;
}

/** The colours the brief carries: those with a role, in role order, oldest first inside a role. */
export function colorsForBrief(colors: readonly BrandColorFacts[]): Array<BrandColorFacts & { role: BrandColorRole }> {
  const withRole = colors.filter((color): color is BrandColorFacts & { role: BrandColorRole } => color.role !== null);
  return COLOR_ROLES.flatMap((role) => withRole.filter((color) => color.role === role));
}

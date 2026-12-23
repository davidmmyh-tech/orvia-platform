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

/** A brand kit is set up (docs/features/onboarding.md, step 3): a main logo and a main colour. Fonts have defaults. */
export function brandReady(facts: { hasMainLogo: boolean; colors: readonly Pick<BrandColorFacts, "role">[] }): boolean {
  return facts.hasMainLogo && facts.colors.some((color) => color.role === "main");
}

/** The side of the square the logo is read at: enough to find its colours, small enough to count fast. */
export const LOGO_SAMPLE_SIZE = 64;

const hexOf = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/** Lightness and saturation from 0 to 1 (HSL). */
function lightSat(r: number, g: number, b: number): { light: number; sat: number } {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const light = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1));
  return { light, sat };
}

/**
 * The main and accent colours of a logo, from its pixels (RGBA, row by row): "take the colours from
 * the logo" (docs/features/brand-assets.md). Transparent pixels and the near-white and near-black
 * of a background are left out; close shades are counted as one, each read as the average of its
 * pixels. The main colour is the commonest coloured shade, the accent the commonest one clearly
 * apart from it. A logo with no colour (black on white) gives its darkest common shade as the main
 * colour and no accent. Pure.
 */
export function logoPalette(rgba: Uint8Array | Buffer): { main: string | null; accent: string | null } {
  type Bucket = { count: number; r: number; g: number; b: number };
  const colored = new Map<number, Bucket>();
  const plain = new Map<number, Bucket>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    if (rgba[i + 3]! < 128) continue;
    const { light, sat } = lightSat(r, g, b);
    if (light > 0.94) continue;
    // Shades within 16 of each other on every channel are one.
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const into = sat >= 0.2 && light > 0.08 ? colored : plain;
    const bucket = into.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    into.set(key, bucket);
  }
  const average = (b: Bucket) => ({ r: b.r / b.count, g: b.g / b.count, b: b.b / b.count, count: b.count });
  const ranked = [...colored.values()].map(average).sort((x, y) => y.count - x.count);
  // A shade under 2% of the logo's coloured pixels is an edge, not a colour of the brand.
  const total = ranked.reduce((sum, c) => sum + c.count, 0);
  const real = ranked.filter((c) => c.count >= total * 0.02);
  const main = real[0];
  if (main) {
    const apart = (c: { r: number; g: number; b: number }) => Math.hypot(c.r - main.r, c.g - main.g, c.b - main.b) > 90;
    const accent = real.slice(1).find(apart);
    return { main: hexOf(main.r, main.g, main.b), accent: accent ? hexOf(accent.r, accent.g, accent.b) : null };
  }
  const dark = [...plain.values()].map(average).sort((x, y) => y.count - x.count)[0];
  return { main: dark ? hexOf(dark.r, dark.g, dark.b) : null, accent: null };
}

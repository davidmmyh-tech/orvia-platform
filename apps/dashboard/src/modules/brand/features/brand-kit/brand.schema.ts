/**
 * The brand kit forms' rules: a colour, the fonts, a photo's details (brand-assets.md). Mirrors the
 * API's brand bodies. Pure.
 */
import { z } from "zod";
import type {
  BrandColor,
  BrandColorBody,
  BrandFonts,
  ColorRole,
  PhotoBody,
  PhotoLabel,
  WorkspaceFile,
} from "../../shared/brand.service";

/**
 * The brand's forms: rules, starting values and what is sent. Pure: no React. The API checks the
 * same rules again.
 */
export const COLOR_ROLES = ["main", "accent", "background", "text", "other"] as const satisfies readonly ColorRole[];
export const PHOTO_LABELS = ["product", "lifestyle", "team"] as const satisfies readonly PhotoLabel[];
export const CAPS = { colorName: 40, fontName: 60 } as const;

/** A select's "nothing chosen": the select cannot hold an empty value. */
export const NONE = "none" as const;
/** In a font's select: a font that is not in the list, named in the field under it. */
export const OTHER_FONT = "other-font";

const required = { error: "validation.required" } as const;
const tooLong = { error: "validation.tooLong" } as const;

/** `#1A2B3C` from `1a2b3c`, `#abc` and the like; null for anything that is not a hex colour. */
export function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(hex)) return `#${hex.toUpperCase()}`;
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${[...hex].map((c) => c + c).join("").toUpperCase()}`;
  return null;
}

export const colorSchema = z.object({
  hex: z
    .string()
    .trim()
    .min(1, required)
    .refine((value) => normalizeHex(value) !== null, { error: "brand.color.hex.error" }),
  name: z.string().trim().max(CAPS.colorName, tooLong),
  role: z.enum([NONE, ...COLOR_ROLES]),
});
export type ColorValues = z.infer<typeof colorSchema>;

export const colorValues = (color?: BrandColor): ColorValues => ({
  hex: color?.hex ?? "",
  name: color?.name ?? "",
  role: color?.role ?? NONE,
});

export const toColorBody = (values: ColorValues): BrandColorBody => ({
  hex: normalizeHex(values.hex) ?? values.hex,
  name: values.name.trim() || null,
  role: values.role === NONE ? null : values.role,
});

const fontName = z.string().trim().max(CAPS.fontName, tooLong);
export const fontsSchema = z
  .object({ heading: z.string(), headingOther: fontName, body: z.string(), bodyOther: fontName })
  .superRefine((values, context) => {
    // "Another font" needs its name.
    for (const field of ["heading", "body"] as const)
      if (values[field] === OTHER_FONT && !values[`${field}Other`])
        context.addIssue({ code: "custom", path: [`${field}Other`], message: required.error });
  });
export type FontsValues = z.infer<typeof fontsSchema>;

/** A saved font in the form: its choice in the list, or "another font" with its name. */
export function fontsValues(fonts: BrandFonts, choices: readonly string[]): FontsValues {
  const pick = (font: string | null) =>
    font === null ? { choice: NONE, other: "" } : choices.includes(font) ? { choice: font, other: "" } : { choice: OTHER_FONT, other: font };
  const heading = pick(fonts.heading);
  const body = pick(fonts.body);
  return { heading: heading.choice, headingOther: heading.other, body: body.choice, bodyOther: body.other };
}

export function toFontsBody(values: FontsValues): BrandFonts {
  const font = (choice: string, other: string) => (choice === NONE ? null : choice === OTHER_FONT ? other.trim() || null : choice);
  return { heading: font(values.heading, values.headingOther), body: font(values.body, values.bodyOther) };
}

export const photoSchema = z.object({ label: z.enum([NONE, ...PHOTO_LABELS]), productId: z.string() });
export type PhotoValues = z.infer<typeof photoSchema>;

/** A product that was removed since reads as none. */
export const photoValues = (photo: WorkspaceFile, productIds: readonly string[]): PhotoValues => ({
  label: photo.photoLabel ?? NONE,
  productId: photo.productId && productIds.includes(photo.productId) ? photo.productId : NONE,
});

export const toPhotoBody = (values: PhotoValues): PhotoBody => ({
  label: values.label === NONE ? null : values.label,
  productId: values.productId === NONE ? null : values.productId,
});

/** What a colour is called on its row and in its buttons: its name, else its hex code. */
export const colorTitle = (color: Pick<BrandColor, "hex" | "name">): string => color.name ?? color.hex;

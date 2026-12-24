type Variant = "main" | "dark";

/**
 * The Designer's redraw of a logo (docs/features/brand-assets.md): what the picture model is asked
 * for each version, and how the plain background it draws on becomes transparent. Pure.
 */

/** The action's name in the ledger, the AI call records and the admin's numbers. */
export const LOGO_REDRAW_ACTION = "brand.logo_redraw";
/** The role of the team that draws. */
export const LOGO_REDRAW_ROLE = "designer";
/** The side of the square a version is drawn in, in pixels. */
export const LOGO_SIDE = 1024;

/** The plain ground each version is drawn on, which is then taken out: white for the main logo, black for the dark one. */
export const LOGO_GROUND: Record<Variant, "white" | "black"> = { main: "white", dark: "black" };

const SAME = "Keep its shapes, its letters and their spelling, its proportions and its layout exactly as they are: change nothing of the design and add nothing to it.";
const FLAT = "Flat and centred, with a small even margin. No shadow, no glow, no gradient that is not in the logo, no texture, no mockup, no frame, no extra text.";

/** What the model is asked, with the logo sent as the picture to change. The same every time. */
export const LOGO_PROMPTS: Record<Variant, string> = {
  main: `Redraw this exact logo sharp and clean, at high resolution, as a crisp vector-like graphic. ${SAME} Keep its colours exactly. ${FLAT} On a plain, pure white background (#FFFFFF).`,
  dark: `Redraw this exact logo as its version for dark backgrounds, sharp and clean, at high resolution, as a crisp vector-like graphic. ${SAME} Make its black, dark and grey parts pure white so they read on a dark background, and keep its bright brand colours as they are. ${FLAT} On a plain, pure black background (#000000).`,
};

/**
 * Takes a plain white or black ground out of a picture (`rgba`, 4 bytes a pixel, changed in place
 * and returned): each pixel becomes as see-through as it is close to the ground's colour, and its
 * own colour is worked back out, so soft edges stay soft and show no halo on another background.
 * Says how much of the picture is left to see (0 to 1): 0 means it was all ground.
 */
export function groundToAlpha(rgba: Buffer, ground: "white" | "black"): number {
  let seen = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    // How far the pixel is from the ground, by its farthest channel.
    const away = ground === "white" ? 255 - Math.min(r, g, b) : Math.max(r, g, b);
    if (away === 0) {
      rgba[i + 3] = 0;
      continue;
    }
    const alpha = away / 255;
    const back = (channel: number) => Math.max(0, Math.min(255, Math.round(ground === "white" ? 255 - (255 - channel) / alpha : channel / alpha)));
    rgba[i] = back(r);
    rgba[i + 1] = back(g);
    rgba[i + 2] = back(b);
    const kept = Math.round((rgba[i + 3]! * away) / 255);
    rgba[i + 3] = kept;
    seen += kept;
  }
  return rgba.length === 0 ? 0 : seen / ((rgba.length / 4) * 255);
}

/** Less of the picture left than this: the model drew nothing but ground, so there is no logo to offer. */
export const LOGO_MIN_SEEN = 0.002;

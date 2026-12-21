import { useEffect } from "react";

/**
 * The fonts a brand can pick from the list, for showing them on the page. Their files ship with the
 * dashboard (nothing is fetched from another site) and each is loaded only when it is first shown.
 * A font named by hand has no file here, so it has no preview. The names match the API's
 * `fontChoices`; one the API adds later simply shows without a preview until it is added here.
 */
const LOADERS: Record<string, () => Promise<unknown>> = {
  Almarai: () => Promise.all([import("@fontsource/almarai/400.css"), import("@fontsource/almarai/700.css")]),
  Amiri: () => Promise.all([import("@fontsource/amiri/400.css"), import("@fontsource/amiri/700.css")]),
  Cairo: () => Promise.all([import("@fontsource/cairo/400.css"), import("@fontsource/cairo/700.css")]),
  Changa: () => Promise.all([import("@fontsource/changa/400.css"), import("@fontsource/changa/700.css")]),
  "El Messiri": () => Promise.all([import("@fontsource/el-messiri/400.css"), import("@fontsource/el-messiri/700.css")]),
  // The dashboard's own Arabic font: already loaded with the app.
  "IBM Plex Sans Arabic": () => Promise.resolve(),
  "Markazi Text": () => Promise.all([import("@fontsource/markazi-text/400.css"), import("@fontsource/markazi-text/700.css")]),
  "Noto Kufi Arabic": () => Promise.all([import("@fontsource/noto-kufi-arabic/400.css"), import("@fontsource/noto-kufi-arabic/700.css")]),
  "Noto Naskh Arabic": () => Promise.all([import("@fontsource/noto-naskh-arabic/400.css"), import("@fontsource/noto-naskh-arabic/700.css")]),
  "Noto Sans Arabic": () => Promise.all([import("@fontsource/noto-sans-arabic/400.css"), import("@fontsource/noto-sans-arabic/700.css")]),
  "Readex Pro": () => Promise.all([import("@fontsource/readex-pro/400.css"), import("@fontsource/readex-pro/700.css")]),
  "Reem Kufi": () => Promise.all([import("@fontsource/reem-kufi/400.css"), import("@fontsource/reem-kufi/700.css")]),
  Rubik: () => Promise.all([import("@fontsource/rubik/400.css"), import("@fontsource/rubik/700.css")]),
  Tajawal: () => Promise.all([import("@fontsource/tajawal/400.css"), import("@fontsource/tajawal/700.css")]),
};

export const PREVIEW_FONTS = Object.keys(LOADERS);

/** Whether the font can be shown: it is one of the list's, with a file here. */
export const hasPreview = (font: string | null | undefined): font is string => typeof font === "string" && font in LOADERS;

/** The CSS `font-family` that shows the font, falling back to the page's own; undefined for one with no preview. */
export const previewFamily = (font: string | null | undefined): string | undefined => (hasPreview(font) ? `"${font}", var(--font-sans, sans-serif)` : undefined);

const started = new Set<string>();

/** Loads one font's files, once. One that does not load leaves the page's own font in its place: nothing to tell anyone. */
async function load(font: string): Promise<void> {
  if (started.has(font)) return;
  started.add(font);
  await LOADERS[font]?.().catch(() => started.delete(font));
}

/** These fonts' files, waited for: for a document of its own that needs them (the page editor's canvas). */
export const loadFonts = async (fonts: ReadonlyArray<string | null | undefined>): Promise<void> => void (await Promise.all(fonts.filter(hasPreview).map(load)));

/** Loads these fonts' files, once each. Others, and ones with no preview, are left alone. */
export function useFontPreviews(fonts: ReadonlyArray<string | null | undefined>): void {
  const wanted = fonts.filter(hasPreview).join("|");
  useEffect(() => {
    for (const font of wanted ? wanted.split("|") : []) void load(font);
  }, [wanted]);
}

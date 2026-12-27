/**
 * The store's templates as the landing's home page shows them (docs/features/sites/demo.md): each
 * one's own name and summary, its thumbnail and the address of its sample store.
 */
import type { Locale } from "@orvistra/content";
import { publicTemplateKeys, type TemplateKey, templates } from "@orvistra/templates";
import bazaarAr from "@orvistra/templates/thumbnails/bazaar.ar.jpg";
import bazaarEn from "@orvistra/templates/thumbnails/bazaar.en.jpg";
import essentialAr from "@orvistra/templates/thumbnails/essential.ar.jpg";
import essentialEn from "@orvistra/templates/thumbnails/essential.en.jpg";
import horizonAr from "@orvistra/templates/thumbnails/horizon.ar.jpg";
import horizonEn from "@orvistra/templates/thumbnails/horizon.en.jpg";
import premiereAr from "@orvistra/templates/thumbnails/premiere.ar.jpg";
import premiereEn from "@orvistra/templates/thumbnails/premiere.en.jpg";
import showcaseAr from "@orvistra/templates/thumbnails/showcase.ar.jpg";
import showcaseEn from "@orvistra/templates/thumbnails/showcase.en.jpg";
import type { StaticImageData } from "next/image";

/**
 * Every template's thumbnail, taken from its own sample store (docs/features/sites/demo.md,
 * `pnpm --filter @orvistra/sites thumbnails`). A template made for one merchant has none and no
 * card (sites/custom-designs.md); a public one with none is left out until its thumbnails are added.
 */
const THUMBNAILS: Partial<Record<TemplateKey, Record<Locale, StaticImageData>>> = {
  essential: { en: essentialEn, ar: essentialAr },
  showcase: { en: showcaseEn, ar: showcaseAr },
  horizon: { en: horizonEn, ar: horizonAr },
  premiere: { en: premiereEn, ar: premiereAr },
  bazaar: { en: bazaarEn, ar: bazaarAr },
};

export interface TemplateCard {
  key: TemplateKey;
  name: string;
  summary: string;
  /** The kinds of products it is made for. */
  productTypes: string[];
  thumbnail: StaticImageData;
  /** Its sample store, in the page's language; null where the demo's address is not set. */
  demo: string | null;
}

/**
 * The demo stores' address (the sites app's demo host), read per request. Locally the sites
 * app's own; null in production without it, and the cards then have no link.
 */
function demoBase(): string | null {
  const base =
    process.env.STORE_DEMO_URL ||
    (process.env.NODE_ENV === "production" ? undefined : "http://demo.localhost:3001");
  return base ? base.replace(/\/+$/, "") : null;
}

/** The newest template, shown first here (the owner's choice, 2026-12-26). The others keep the order a person choosing one sees. */
const FIRST: TemplateKey = "bazaar";

/** The templates as the landing shows them: their own names and summaries, in the page's language. */
export function templateCards(locale: Locale): TemplateCard[] {
  const base = demoBase();
  const keys = publicTemplateKeys();
  const ordered = keys.includes(FIRST) ? [FIRST, ...keys.filter((key) => key !== FIRST)] : keys;
  return ordered.flatMap((key) => {
    const thumbnail = THUMBNAILS[key];
    if (!thumbnail) return [];
    return [
      {
        key,
        name: templates[key].name[locale],
        summary: templates[key].summary[locale],
        productTypes: templates[key].productTypes.map((type) => type[locale]),
        thumbnail: thumbnail[locale],
        // The sample store's own language is English at its root, Arabic under /ar.
        demo: base ? `${base}/${key}${locale === "ar" ? "/ar" : ""}` : null,
      },
    ];
  });
}

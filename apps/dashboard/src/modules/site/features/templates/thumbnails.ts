import type { TemplateKey } from "@orvistra/templates";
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

/**
 * Every template's thumbnail, taken from its own sample store (docs/features/sites/demo.md,
 * `pnpm --filter @orvistra/sites thumbnails`), the same pictures the landing shows. Keyed by
 * template, so a new one is refused here until its thumbnails are added.
 */
export const THUMBNAILS: Record<TemplateKey, Record<"en" | "ar", string>> = {
  essential: { en: essentialEn, ar: essentialAr },
  showcase: { en: showcaseEn, ar: showcaseAr },
  horizon: { en: horizonEn, ar: horizonAr },
  premiere: { en: premiereEn, ar: premiereAr },
  bazaar: { en: bazaarEn, ar: bazaarAr },
};

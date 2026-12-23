import { Module } from "@nestjs/common";
import { BrandKits } from "./domain/brand-kits";

/** Public surface for other modules (they import only this file). */
export { BrandKits } from "./domain/brand-kits";
export { BRAND_CAPS, type BrandColorFacts, type BrandFacts, brandReady, COLOR_ROLES, colorsForBrief, FONT_CHOICES, LOGO_SAMPLE_SIZE, logoPalette } from "./domain/brand-rules";
export { BrandColorDto, BrandColorInputDto, BrandFontsDto, BrandKitDto } from "./domain/brand.dto";
export { BrandEvent } from "./domain/brand.events";
export { brandRules } from "./retention";

/**
 * A workspace's colours and fonts (docs/features/brand-assets.md). It depends on nothing, so the
 * brief can read it; logos and photos are files, and the dashboard's routes put the two together.
 */
@Module({
  providers: [BrandKits],
  exports: [BrandKits],
})
export class BrandModule {}

-- The photos of the product a person picked for the template's videos (docs/features/sites/fill.md, "The film").
ALTER TABLE "store_site_fills" ADD COLUMN "video_photos" JSONB NOT NULL DEFAULT '[]';

-- The fill action also asks the Designer for pictures (docs/features/sites/fill.md): whether the
-- person asked for them, how many places there were, how many were made, and why fewer.
ALTER TABLE "store_site_fills" ADD COLUMN "with_pictures" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "store_site_fills" ADD COLUMN "pictures_asked" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "store_site_fills" ADD COLUMN "pictures" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "store_site_fills" ADD COLUMN "picture_error" TEXT;

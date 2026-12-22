-- A run of the Web designer that adapts the texts a store had in another template (docs/features/sites/fill.md, "After changing template").
ALTER TABLE "store_site_fills" ADD COLUMN "adapt_from" TEXT;

-- "Draft again" (docs/features/sites/fill.md).
ALTER TABLE "store_site_fills" ADD COLUMN "fresh" BOOLEAN NOT NULL DEFAULT false;

-- Which store gave an address up (docs/features/sites/publishing.md): a visitor on the old
-- address is sent to that store's new one while the hold lasts. Null for a store that is gone.
ALTER TABLE "store_slug_holds" ADD COLUMN "store_id" UUID;
ALTER TABLE "store_slug_holds" ADD CONSTRAINT "store_slug_holds_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "store_slug_holds_store_id_idx" ON "store_slug_holds"("store_id");

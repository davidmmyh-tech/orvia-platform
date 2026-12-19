-- The Store manager's work (docs/features/commerce/store-manager.md): a product drafted from a
-- person's words and pictures, kept here until they approve or discard it.
CREATE TABLE "product_drafts" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID,
    "words" TEXT NOT NULL,
    "file_ids" UUID[],
    "group_key" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "proposal" JSONB,
    "decision" TEXT,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "requested_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "queued_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    "decided_at" TIMESTAMP(3),
    CONSTRAINT "product_drafts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "product_drafts_store_id_created_at_idx" ON "product_drafts"("store_id", "created_at");
-- One draft at a time per product: a second "Prepare" is refused while the first is running or waits for its answer.
CREATE UNIQUE INDEX "product_drafts_one_per_product" ON "product_drafts"("product_id") WHERE "status" IN ('queued', 'working') OR "decision" = 'open';
ALTER TABLE "product_drafts" ADD CONSTRAINT "product_drafts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_drafts" ADD CONSTRAINT "product_drafts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_drafts" ADD CONSTRAINT "product_drafts_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

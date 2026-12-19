-- A run of the fill action on a store's site (docs/features/sites/fill.md): who asked, for the
-- whole site or one group, how it ended and what it took. What was written is in the site's
-- settings, never here.
CREATE TABLE "store_site_fills" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "template_key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "group_key" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "filled" INTEGER NOT NULL DEFAULT 0,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "requested_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    CONSTRAINT "store_site_fills_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "store_site_fills_store_id_created_at_idx" ON "store_site_fills"("store_id", "created_at");
-- One run at a time per store: a second one is refused while the first is waiting or working.
CREATE UNIQUE INDEX "store_site_fills_one_running" ON "store_site_fills"("store_id") WHERE "status" IN ('queued', 'working');
ALTER TABLE "store_site_fills" ADD CONSTRAINT "store_site_fills_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_site_fills" ADD CONSTRAINT "store_site_fills_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

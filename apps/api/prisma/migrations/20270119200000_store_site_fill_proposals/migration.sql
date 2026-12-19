-- On a public store a run of the fill action writes nothing: what it made is kept on the run as
-- a proposal until the person approves or discards it (docs/features/sites/fill.md).
ALTER TABLE "store_site_fills" ADD COLUMN "proposal" TEXT;
ALTER TABLE "store_site_fills" ADD COLUMN "changes" JSONB;
ALTER TABLE "store_site_fills" ADD COLUMN "decided_at" TIMESTAMP(3);
CREATE INDEX "store_site_fills_open_proposal" ON "store_site_fills"("store_id") WHERE "proposal" = 'open';

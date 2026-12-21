-- A run of the Web designer on a custom page (docs/features/sites/custom-pages.md): who asked,
-- how it ended, what it took, and the draft it replaced until the page is saved again.
CREATE TABLE "store_page_runs" (
    "id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "before" JSONB,
    "revision" INTEGER,
    "requested_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    CONSTRAINT "store_page_runs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "store_page_runs_page_id_created_at_idx" ON "store_page_runs"("page_id", "created_at");
CREATE INDEX "store_page_runs_created_at_idx" ON "store_page_runs"("created_at");
-- One run at a time per page: a second one is refused while the first is waiting or working.
CREATE UNIQUE INDEX "store_page_runs_one_running" ON "store_page_runs"("page_id") WHERE "status" IN ('queued', 'working');
ALTER TABLE "store_page_runs" ADD CONSTRAINT "store_page_runs_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "store_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_page_runs" ADD CONSTRAINT "store_page_runs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The landing page a campaign's task made, beside its words.
ALTER TABLE "task_drafts" ADD COLUMN "page_id" UUID;
CREATE INDEX "task_drafts_page_id_idx" ON "task_drafts"("page_id");
ALTER TABLE "task_drafts" ADD CONSTRAINT "task_drafts_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "store_pages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

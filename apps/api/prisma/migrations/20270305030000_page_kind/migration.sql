-- The kind of page the Web designer was asked for (docs/features/sites/custom-pages.md, The kinds
-- of page). Null: nobody chose.
ALTER TABLE "store_page_runs" ADD COLUMN     "kind" TEXT;

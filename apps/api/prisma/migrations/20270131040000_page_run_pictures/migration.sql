-- The Designer's pictures for a custom page (docs/features/sites/custom-pages.md): whether they were asked for, and what became of them.
ALTER TABLE "store_page_runs"
    ADD COLUMN "with_pictures" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "pictures_asked" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "pictures" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "picture_error" TEXT;

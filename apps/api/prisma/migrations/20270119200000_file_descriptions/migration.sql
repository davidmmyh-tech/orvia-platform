-- A file gains a description: what it shows, in a person's own words. Its name (original_name) can now be changed too.
ALTER TABLE "workspace_files" ADD COLUMN "description" TEXT;

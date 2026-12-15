-- The Designer makes a set of pictures per task (decided 2026-12-15): each picture of a draft,
-- what it was made from, its shape and the posts it goes with.
CREATE TYPE "DesignFormat" AS ENUM ('square', 'portrait', 'tall', 'wide');

CREATE TABLE "task_draft_pictures" (
    "id" UUID NOT NULL,
    "draft_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "format" "DesignFormat" NOT NULL,
    "for_posts" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "prompt" TEXT NOT NULL,
    "file_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_draft_pictures_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "task_draft_pictures_draft_id_position_key" ON "task_draft_pictures"("draft_id", "position");
CREATE INDEX "task_draft_pictures_workspace_id_idx" ON "task_draft_pictures"("workspace_id");
CREATE INDEX "task_draft_pictures_file_id_idx" ON "task_draft_pictures"("file_id");

ALTER TABLE "task_draft_pictures" ADD CONSTRAINT "task_draft_pictures_draft_id_fkey" FOREIGN KEY ("draft_id") REFERENCES "task_drafts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_draft_pictures" ADD CONSTRAINT "task_draft_pictures_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_draft_pictures" ADD CONSTRAINT "task_draft_pictures_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "workspace_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A picture made before sets existed is a set of one.
INSERT INTO "task_draft_pictures" ("id", "draft_id", "workspace_id", "position", "format", "prompt", "file_id", "created_at")
SELECT gen_random_uuid(), "id", "workspace_id", 0, 'square', "text", "file_id", "created_at" FROM "task_drafts" WHERE "file_id" IS NOT NULL;

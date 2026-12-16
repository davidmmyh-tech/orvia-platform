-- The Product designer (decided 2026-12-15, built 2026-12-16): a task a person asks for directly,
-- outside any plan and campaign, from photos of the product or a description. A plan's tasks keep
-- their plan and campaign; the new columns are null or empty for them. A 3D model is made twice:
-- a cheap preview first, and the full model once a person approved the preview.
CREATE TYPE "task_make" AS ENUM ('shots', 'model3d');

ALTER TABLE "campaign_tasks"
  ALTER COLUMN "plan_id" DROP NOT NULL,
  ALTER COLUMN "campaign_id" DROP NOT NULL,
  ADD COLUMN "make" "task_make",
  ADD COLUMN "source_file_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN "seed" INTEGER,
  ADD COLUMN "full" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "asked_by_id" UUID;

ALTER TABLE "campaign_tasks" ADD CONSTRAINT "campaign_tasks_asked_by_id_fkey" FOREIGN KEY ("asked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "task_drafts" ADD COLUMN "preview" BOOLEAN NOT NULL DEFAULT false;

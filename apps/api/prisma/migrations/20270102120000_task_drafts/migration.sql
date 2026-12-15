-- Running tasks (plan 08 step 8, second part): what a task used and why it stopped, and its drafts.
ALTER TABLE "campaign_tasks" ADD COLUMN "error" TEXT;
ALTER TABLE "campaign_tasks" ADD COLUMN "credits" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "campaign_tasks" ADD COLUMN "started_at" TIMESTAMP(3);

CREATE TABLE "task_drafts" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "file_id" UUID,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_drafts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "task_drafts_task_id_version_key" ON "task_drafts"("task_id", "version");
CREATE INDEX "task_drafts_workspace_id_idx" ON "task_drafts"("workspace_id");
CREATE INDEX "task_drafts_file_id_idx" ON "task_drafts"("file_id");

ALTER TABLE "task_drafts" ADD CONSTRAINT "task_drafts_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "campaign_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_drafts" ADD CONSTRAINT "task_drafts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_drafts" ADD CONSTRAINT "task_drafts_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "workspace_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

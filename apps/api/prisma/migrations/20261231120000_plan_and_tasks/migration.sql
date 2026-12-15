-- A campaign's plan and its tasks (plan 08 step 8, first part).
CREATE TYPE "plan_status" AS ENUM ('draft', 'approved');
CREATE TYPE "task_status" AS ENUM ('queued', 'waiting', 'working', 'in_review', 'approved', 'changes_requested', 'failed', 'cancelled');

CREATE TABLE "campaign_plans" (
    "id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "status" "plan_status" NOT NULL DEFAULT 'draft',
    "lines" JSONB NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL,
    "created_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "approved_by_id" UUID,

    CONSTRAINT "campaign_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "campaign_tasks" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "what" TEXT NOT NULL,
    "product_ids" UUID[],
    "waits_for_id" UUID,
    "position" INTEGER NOT NULL,
    "status" "task_status" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_tasks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "campaign_plans_campaign_id_key" ON "campaign_plans"("campaign_id");
CREATE INDEX "campaign_plans_workspace_id_idx" ON "campaign_plans"("workspace_id");
CREATE INDEX "campaign_tasks_campaign_id_position_idx" ON "campaign_tasks"("campaign_id", "position");
CREATE INDEX "campaign_tasks_workspace_id_status_idx" ON "campaign_tasks"("workspace_id", "status");
CREATE INDEX "campaign_tasks_status_updated_at_idx" ON "campaign_tasks"("status", "updated_at");

ALTER TABLE "campaign_plans" ADD CONSTRAINT "campaign_plans_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaign_plans" ADD CONSTRAINT "campaign_plans_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaign_plans" ADD CONSTRAINT "campaign_plans_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "campaign_plans" ADD CONSTRAINT "campaign_plans_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "campaign_tasks" ADD CONSTRAINT "campaign_tasks_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "campaign_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaign_tasks" ADD CONSTRAINT "campaign_tasks_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaign_tasks" ADD CONSTRAINT "campaign_tasks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaign_tasks" ADD CONSTRAINT "campaign_tasks_waits_for_id_fkey" FOREIGN KEY ("waits_for_id") REFERENCES "campaign_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

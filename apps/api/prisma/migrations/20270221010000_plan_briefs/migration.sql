-- Plans carry decisions (docs/features/plan-and-tasks.md, Briefs; plan 17, stage 3): the
-- campaign's direction with its plan, and what was decided for each task with the task.

-- AlterTable: the direction (empty: none), and whether the person wrote it themselves.
ALTER TABLE "campaign_plans" ADD COLUMN     "direction" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "direction_edited" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: a task's brief (the Designer's pictures, the Videographer's storyboard, the Web
-- designer's page). Null on every row there is: a task with none, and a video asked before, which
-- is read from the columns it was stored in.
ALTER TABLE "campaign_tasks" ADD COLUMN     "brief" JSONB;

-- An approved plan can be changed and approved again (docs/features/plan-and-tasks.md, Changing an
-- approved plan): each Social manager's task keeps when its posts were stored, so a later approval
-- stores only the new ones. Those whose posts are stored already take their plan's time, or their first post's.
ALTER TABLE "campaign_tasks" ADD COLUMN     "posts_stored_at" TIMESTAMP(3);
UPDATE "campaign_tasks" AS t SET "posts_stored_at" = COALESCE(p."posts_stored_at", (SELECT MIN(o."created_at") FROM "posts" AS o WHERE o."task_id" = t."id")) FROM "campaign_plans" AS p WHERE t."plan_id" = p."id" AND t."role" = 'social';

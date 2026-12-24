-- The Copywriter is no longer a role of the team (decided 2026-12-24): posts are the Social
-- manager's, a landing page the Web designer's, a product's words the Store manager's. What was
-- kept under its id goes with it. A task that still waited for one of its tasks starts from its
-- own words: it is queued first, then left waiting for nothing when the task is deleted.
-- AI call records keep the id: they are the history of what was spent.
UPDATE "campaign_tasks" SET "status" = 'queued'
WHERE "status" = 'waiting' AND "waits_for_id" IN (SELECT "id" FROM "campaign_tasks" WHERE "role" = 'copywriter');
DELETE FROM "campaign_tasks" WHERE "role" = 'copywriter';
DELETE FROM "role_chats" WHERE "role" = 'copywriter';
DELETE FROM "role_auto_approvals" WHERE "role" = 'copywriter';

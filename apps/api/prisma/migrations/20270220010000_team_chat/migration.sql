-- The Team lead is now the Team chat (decided 2026-12-25): the role's id, wherever a role's id is stored.
-- A role's id is stored only in these five text columns: no enum holds one, and no JSON does
-- (a proposal's item is given its role when it is read, and a plan's task is never the chat's).
UPDATE "ai_calls" SET "role" = 'chat' WHERE "role" = 'lead';
UPDATE "output_feedback" SET "role" = 'chat' WHERE "role" = 'lead';
UPDATE "role_chats" SET "role" = 'chat' WHERE "role" = 'lead';
UPDATE "campaign_tasks" SET "role" = 'chat' WHERE "role" = 'lead';
UPDATE "role_auto_approvals" SET "role" = 'chat' WHERE "role" = 'lead';

-- The Strategist is now the Team lead (plan 15, stage 2): the role's id, wherever work is recorded under it.
UPDATE "ai_calls" SET "role" = 'lead' WHERE "role" = 'strategist';
UPDATE "output_feedback" SET "role" = 'lead' WHERE "role" = 'strategist';
UPDATE "role_chats" SET "role" = 'lead' WHERE "role" = 'strategist';
UPDATE "campaign_tasks" SET "role" = 'lead' WHERE "role" = 'strategist';

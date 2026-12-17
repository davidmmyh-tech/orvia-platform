-- The role an AI call was for (docs/features/team-roles.md, The registry). Null: work that is no role's.
ALTER TABLE "ai_calls" ADD COLUMN "role" TEXT;

-- CreateIndex
CREATE INDEX "ai_calls_role_created_at_idx" ON "ai_calls"("role", "created_at");

-- Calls already recorded whose action names the role: the campaign chat and the plan are the Strategist's.
-- A talk's or a task's role is not on the call, so those stay without one.
UPDATE "ai_calls" SET "role" = 'strategist' WHERE "action" IN ('chat.reply', 'chat.summary', 'team.plan');

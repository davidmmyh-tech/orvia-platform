-- Reviewing a draft (decided 2026-12-15): a person approves it, or asks for changes with a note.
-- The note stays on the task until the role's next draft is made from it.
ALTER TABLE "campaign_tasks" ADD COLUMN "change_note" TEXT;

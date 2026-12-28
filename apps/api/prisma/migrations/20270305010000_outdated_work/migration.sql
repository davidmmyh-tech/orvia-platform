-- What a newer piece of work took the place of (docs/features/ai-and-chat.md, When a card is
-- outdated): a proposal of the Team chat and a task of the team each say which one replaced them,
-- so an old card says it is outdated and leads to the newer one.
ALTER TABLE "chat_proposals" ADD COLUMN     "replaced_by_id" UUID;
CREATE INDEX "chat_proposals_replaced_by_id_idx" ON "chat_proposals"("replaced_by_id");
ALTER TABLE "chat_proposals" ADD CONSTRAINT "chat_proposals_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "chat_proposals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "campaign_tasks" ADD COLUMN     "replaced_by_id" UUID;
CREATE INDEX "campaign_tasks_replaced_by_id_idx" ON "campaign_tasks"("replaced_by_id");
ALTER TABLE "campaign_tasks" ADD CONSTRAINT "campaign_tasks_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "campaign_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

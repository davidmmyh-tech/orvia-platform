-- Campaigns (plan 08 step 6): a chat belongs to a campaign. The workspace chats written before are
-- deleted, as decided 2026-12-13 (development data only); their messages go with them.
DELETE FROM "chat_conversations";

CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "goal" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "summarized_through_id" UUID,
    "credits_used" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "campaigns_workspace_id_updated_at_idx" ON "campaigns"("workspace_id", "updated_at");

ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "chat_conversations" ADD COLUMN "campaign_id" UUID NOT NULL;
CREATE UNIQUE INDEX "chat_conversations_campaign_id_key" ON "chat_conversations"("campaign_id");
ALTER TABLE "chat_conversations" ADD CONSTRAINT "chat_conversations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Many chats, about a campaign or about nothing in particular (plan 15, stage 3). The working summary is the chat's own.
ALTER TABLE "chat_conversations" ALTER COLUMN "campaign_id" DROP NOT NULL;
ALTER TABLE "chat_conversations" ADD COLUMN "summary" TEXT NOT NULL DEFAULT '';
ALTER TABLE "chat_conversations" ADD COLUMN "summarized_through_id" UUID;
ALTER TABLE "chat_conversations" ADD COLUMN "compacted_at" TIMESTAMP(3);

UPDATE "chat_conversations" AS c SET "summary" = k."summary", "summarized_through_id" = k."summarized_through_id"
FROM "campaigns" AS k WHERE k."id" = c."campaign_id";

ALTER TABLE "campaigns" DROP COLUMN "summary";
ALTER TABLE "campaigns" DROP COLUMN "summarized_through_id";

-- A picture sent in a chat is read once and kept as words (plan 15, stage 3).
ALTER TABLE "chat_message_files" ADD COLUMN "description" TEXT;

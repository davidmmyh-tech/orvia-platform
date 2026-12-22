-- Work the Team lead proposes in a chat, confirmed by a person (plan 15, stage 4).
CREATE TABLE "chat_proposals" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "error_code" TEXT,
    "result" JSONB,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_proposals_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "chat_proposals_message_id_idx" ON "chat_proposals"("message_id");
CREATE INDEX "chat_proposals_workspace_id_idx" ON "chat_proposals"("workspace_id");

ALTER TABLE "chat_proposals" ADD CONSTRAINT "chat_proposals_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_proposals" ADD CONSTRAINT "chat_proposals_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_proposals" ADD CONSTRAINT "chat_proposals_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

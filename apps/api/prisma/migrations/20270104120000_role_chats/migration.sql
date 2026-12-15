-- Talking to one role (team-roles.md, Talking to a role): a workspace's conversation with a role,
-- in general or about one campaign, and its messages.
CREATE TABLE "role_chats" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "campaign_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_chats_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "role_chat_messages" (
    "id" UUID NOT NULL,
    "chat_id" UUID NOT NULL,
    "role" "chat_role" NOT NULL,
    "content" TEXT NOT NULL,
    "credits" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "role_chats_workspace_id_role_scope_key" ON "role_chats"("workspace_id", "role", "scope");
CREATE INDEX "role_chats_campaign_id_idx" ON "role_chats"("campaign_id");
CREATE INDEX "role_chat_messages_chat_id_created_at_idx" ON "role_chat_messages"("chat_id", "created_at");

ALTER TABLE "role_chats" ADD CONSTRAINT "role_chats_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_chats" ADD CONSTRAINT "role_chats_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_chat_messages" ADD CONSTRAINT "role_chat_messages_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "role_chats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

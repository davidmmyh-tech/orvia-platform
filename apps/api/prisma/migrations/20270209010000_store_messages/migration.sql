-- A shopper's message to a store, from its contact page or its chat bubble while away (docs/features/sites/messages.md).
CREATE TYPE "store_message_kind" AS ENUM ('complaint', 'feedback', 'question');
CREATE TYPE "store_message_status" AS ENUM ('new', 'read', 'done');
CREATE TYPE "store_message_source" AS ENUM ('contact', 'chat_away');

CREATE TABLE "store_messages" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "kind" "store_message_kind" NOT NULL,
    "source" "store_message_source" NOT NULL,
    "status" "store_message_status" NOT NULL DEFAULT 'new',
    "body" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "language" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL,
    "changed_by_id" UUID,

    CONSTRAINT "store_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "store_messages_store_id_status_created_at_idx" ON "store_messages"("store_id", "status", "created_at");
CREATE INDEX "store_messages_changed_at_idx" ON "store_messages"("changed_at");

ALTER TABLE "store_messages" ADD CONSTRAINT "store_messages_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_messages" ADD CONSTRAINT "store_messages_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

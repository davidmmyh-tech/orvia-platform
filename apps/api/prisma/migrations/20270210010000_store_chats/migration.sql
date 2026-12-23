-- CreateEnum
CREATE TYPE "store_chat_status" AS ENUM ('open', 'closed');

-- CreateEnum
CREATE TYPE "store_chat_author" AS ENUM ('shopper', 'merchant');

-- CreateTable
CREATE TABLE "store_chat_settings" (
    "store_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "hours" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "store_chat_settings_pkey" PRIMARY KEY ("store_id")
);

-- CreateTable
CREATE TABLE "store_chats" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "status" "store_chat_status" NOT NULL DEFAULT 'open',
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "language" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "last_line_at" TIMESTAMP(3) NOT NULL,
    "waiting_since" TIMESTAMP(3),
    "unread_by_merchant" BOOLEAN NOT NULL DEFAULT true,
    "closed_at" TIMESTAMP(3),
    "changed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_chats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_chat_lines" (
    "id" UUID NOT NULL,
    "chat_id" UUID NOT NULL,
    "author" "store_chat_author" NOT NULL,
    "user_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_chat_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "store_chats_token_hash_key" ON "store_chats"("token_hash");

-- CreateIndex
CREATE INDEX "store_chats_store_id_status_last_line_at_idx" ON "store_chats"("store_id", "status", "last_line_at");

-- CreateIndex
CREATE INDEX "store_chats_changed_at_idx" ON "store_chats"("changed_at");

-- CreateIndex
CREATE INDEX "store_chat_lines_chat_id_created_at_idx" ON "store_chat_lines"("chat_id", "created_at");

-- AddForeignKey
ALTER TABLE "store_chat_settings" ADD CONSTRAINT "store_chat_settings_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_chat_settings" ADD CONSTRAINT "store_chat_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_chats" ADD CONSTRAINT "store_chats_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_chat_lines" ADD CONSTRAINT "store_chat_lines_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "store_chats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_chat_lines" ADD CONSTRAINT "store_chat_lines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

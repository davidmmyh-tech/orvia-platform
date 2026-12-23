-- CreateEnum
CREATE TYPE "support_status" AS ENUM ('waiting_on_staff', 'waiting_on_merchant', 'closed');

-- CreateEnum
CREATE TYPE "support_close_reason" AS ENUM ('staff', 'no_reply');

-- AlterEnum
ALTER TYPE "staff_role" ADD VALUE 'support';

-- AlterEnum
ALTER TYPE "workspace_file_kind" ADD VALUE 'support_picture';

-- AlterTable
ALTER TABLE "workspace_files" ADD COLUMN     "support_line_id" UUID;

-- CreateTable
CREATE TABLE "support_conversations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "workspace_id" UUID,
    "page" TEXT,
    "status" "support_status" NOT NULL DEFAULT 'waiting_on_staff',
    "status_since" TIMESTAMP(3) NOT NULL,
    "staff_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "last_line_at" TIMESTAMP(3) NOT NULL,
    "unread_by_user" BOOLEAN NOT NULL DEFAULT false,
    "noticed_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "closed_reason" "support_close_reason",

    CONSTRAINT "support_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_lines" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "user_id" UUID,
    "staff_id" UUID,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_hours" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "hours" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "support_hours_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "support_conversations_status_status_since_idx" ON "support_conversations"("status", "status_since");

-- CreateIndex
CREATE INDEX "support_conversations_user_id_created_at_idx" ON "support_conversations"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "support_conversations_closed_at_idx" ON "support_conversations"("closed_at");

-- CreateIndex
CREATE INDEX "support_lines_conversation_id_created_at_idx" ON "support_lines"("conversation_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_files_support_line_id_key" ON "workspace_files"("support_line_id");

-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_support_line_id_fkey" FOREIGN KEY ("support_line_id") REFERENCES "support_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_conversations" ADD CONSTRAINT "support_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_conversations" ADD CONSTRAINT "support_conversations_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_conversations" ADD CONSTRAINT "support_conversations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_conversations" ADD CONSTRAINT "support_conversations_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_lines" ADD CONSTRAINT "support_lines_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "support_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_lines" ADD CONSTRAINT "support_lines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_lines" ADD CONSTRAINT "support_lines_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_hours" ADD CONSTRAINT "support_hours_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


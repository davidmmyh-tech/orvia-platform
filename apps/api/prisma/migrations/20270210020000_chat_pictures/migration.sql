-- AlterEnum
ALTER TYPE "workspace_file_kind" ADD VALUE 'chat_picture';

-- AlterTable
ALTER TABLE "workspace_files" ADD COLUMN     "chat_line_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "workspace_files_chat_line_id_key" ON "workspace_files"("chat_line_id");

-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_chat_line_id_fkey" FOREIGN KEY ("chat_line_id") REFERENCES "store_chat_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

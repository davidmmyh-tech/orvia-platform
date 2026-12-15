-- Pictures sent with a chat message (plan 08 step 6): a pointer to a workspace file, never a copy.
-- A deleted file leaves the row with no file, so the message can say a picture was removed.
CREATE TABLE "chat_message_files" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "file_id" UUID,
    "position" INTEGER NOT NULL,

    CONSTRAINT "chat_message_files_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "chat_message_files_message_id_idx" ON "chat_message_files"("message_id");
CREATE INDEX "chat_message_files_file_id_idx" ON "chat_message_files"("file_id");

ALTER TABLE "chat_message_files" ADD CONSTRAINT "chat_message_files_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_message_files" ADD CONSTRAINT "chat_message_files_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "workspace_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

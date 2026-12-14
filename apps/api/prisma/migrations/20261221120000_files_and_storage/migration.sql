-- CreateEnum
CREATE TYPE "workspace_file_kind" AS ENUM ('logo', 'photo', 'variant', 'generated_design', 'generated_model');

-- CreateEnum
CREATE TYPE "workspace_file_status" AS ENUM ('uploading', 'ready', 'failed');

-- AlterEnum
ALTER TYPE "limit_feature" ADD VALUE 'storageMb';

-- AlterTable
ALTER TABLE "workspaces" ADD COLUMN     "storage_bytes" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "workspace_files" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "kind" "workspace_file_kind" NOT NULL,
    "parent_id" UUID,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "uploaded_by_id" UUID,
    "status" "workspace_file_status" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_deletions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "storage_key" TEXT NOT NULL,
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,

    CONSTRAINT "storage_deletions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workspace_files_storage_key_key" ON "workspace_files"("storage_key");

-- CreateIndex
CREATE INDEX "workspace_files_workspace_id_created_at_idx" ON "workspace_files"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "workspace_files_parent_id_idx" ON "workspace_files"("parent_id");

-- CreateIndex
CREATE INDEX "workspace_files_status_created_at_idx" ON "workspace_files"("status", "created_at");

-- CreateIndex
CREATE INDEX "storage_deletions_queued_at_idx" ON "storage_deletions"("queued_at");

-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "workspace_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A deleted file's blob is queued for removal by the database itself, so no way of deleting a row
-- (the file, its workspace, its account) can leave a blob behind (files-and-storage.md, Deleting).
CREATE FUNCTION "queue_storage_deletion"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "storage_deletions" ("storage_key") VALUES (OLD."storage_key");
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "workspace_files_queue_storage_deletion"
AFTER DELETE ON "workspace_files"
FOR EACH ROW EXECUTE FUNCTION "queue_storage_deletion"();

-- A file's size is never negative, and a workspace's running total never goes below zero.
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_size_not_negative" CHECK ("size_bytes" >= 0);
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_storage_bytes_not_negative" CHECK ("storage_bytes" >= 0);

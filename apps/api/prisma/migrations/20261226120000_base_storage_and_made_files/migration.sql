-- AlterTable
ALTER TABLE "workspace_files" ADD COLUMN "expires_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "workspace_files_expires_at_idx" ON "workspace_files"("expires_at");

-- CreateTable
CREATE TABLE "storage_settings" (
    "id" TEXT NOT NULL,
    "base_storage_mb" INTEGER NOT NULL,
    "made_file_keep_days" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "storage_settings_pkey" PRIMARY KEY ("id")
);

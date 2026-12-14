-- CreateEnum
CREATE TYPE "account_export_status" AS ENUM ('queued', 'building', 'ready', 'failed');

-- CreateTable
CREATE TABLE "account_exports" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "requested_by_id" UUID,
    "status" "account_export_status" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "size_bytes" BIGINT,
    "file_count" INTEGER,
    "missing_count" INTEGER,
    "error_code" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "account_exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_checks" (
    "id" UUID NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    "blobs" INTEGER NOT NULL DEFAULT 0,
    "orphans" INTEGER NOT NULL DEFAULT 0,
    "orphans_removed" INTEGER NOT NULL DEFAULT 0,
    "held" BOOLEAN NOT NULL DEFAULT false,
    "missing" INTEGER NOT NULL DEFAULT 0,
    "missing_file_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "tmp_cleared" INTEGER NOT NULL DEFAULT 0,
    "error_code" TEXT,
    "started_by_id" UUID,

    CONSTRAINT "storage_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_exports_storage_key_key" ON "account_exports"("storage_key");

-- CreateIndex
CREATE INDEX "account_exports_account_id_created_at_idx" ON "account_exports"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "account_exports_expires_at_idx" ON "account_exports"("expires_at");

-- CreateIndex
CREATE INDEX "storage_checks_started_at_idx" ON "storage_checks"("started_at");

-- AddForeignKey
ALTER TABLE "account_exports" ADD CONSTRAINT "account_exports_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_exports" ADD CONSTRAINT "account_exports_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- An export's ZIP is removed like a file's blob: deleting the row queues its key, whatever deleted it
-- (a person asking for a new export, the expiry, the account's purge).
CREATE TRIGGER "account_exports_queue_storage_deletion"
AFTER DELETE ON "account_exports"
FOR EACH ROW EXECUTE FUNCTION "queue_storage_deletion"();

-- One export in progress per account.
CREATE UNIQUE INDEX "account_exports_one_in_progress" ON "account_exports" ("account_id") WHERE "status" IN ('queued', 'building');

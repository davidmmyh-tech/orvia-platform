-- CreateEnum
CREATE TYPE "account_deletion_status" AS ENUM ('scheduled', 'canceled', 'completed');

-- CreateTable
CREATE TABLE "account_deletions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "status" "account_deletion_status" NOT NULL,
    "user_deleted" BOOLEAN,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "account_deletions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_deletions_account_id_idx" ON "account_deletions"("account_id");

-- CreateIndex
CREATE INDEX "account_deletions_status_due_at_idx" ON "account_deletions"("status", "due_at");

-- One scheduled deletion per account at a time.
CREATE UNIQUE INDEX "account_deletions_one_scheduled" ON "account_deletions"("account_id") WHERE "status" = 'scheduled';

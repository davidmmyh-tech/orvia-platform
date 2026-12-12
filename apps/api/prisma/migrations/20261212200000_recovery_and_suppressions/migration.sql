-- CreateEnum
CREATE TYPE "account_recovery_status" AS ENUM ('unconfirmed', 'waiting', 'linked', 'approved', 'rejected', 'canceled', 'expired');

-- CreateEnum
CREATE TYPE "account_recovery_rejection" AS ENUM ('no_account', 'not_convinced', 'other');

-- CreateEnum
CREATE TYPE "email_suppression_reason" AS ENUM ('bounced', 'complained');

-- CreateTable
CREATE TABLE "account_recovery_requests" (
    "id" UUID NOT NULL,
    "status" "account_recovery_status" NOT NULL,
    "locale" "locale" NOT NULL,
    "name" TEXT NOT NULL,
    "new_email" TEXT NOT NULL,
    "old_email" TEXT,
    "answers" JSONB NOT NULL,
    "confirm_token_hash" TEXT,
    "confirm_expires_at" TIMESTAMP(3) NOT NULL,
    "account_id" UUID,
    "user_id" UUID,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "linked_at" TIMESTAMP(3),
    "linked_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "decided_by_id" UUID,
    "rejection" "account_recovery_rejection",
    "staff_note" TEXT,

    CONSTRAINT "account_recovery_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_suppressions" (
    "email_hash" TEXT NOT NULL,
    "reason" "email_suppression_reason" NOT NULL,
    "provider_event_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_suppressions_pkey" PRIMARY KEY ("email_hash")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_recovery_requests_confirm_token_hash_key" ON "account_recovery_requests"("confirm_token_hash");

-- CreateIndex
CREATE INDEX "account_recovery_requests_status_requested_at_idx" ON "account_recovery_requests"("status", "requested_at");

-- CreateIndex
CREATE INDEX "account_recovery_requests_account_id_linked_at_idx" ON "account_recovery_requests"("account_id", "linked_at");

-- CreateIndex
CREATE INDEX "account_recovery_requests_user_id_status_idx" ON "account_recovery_requests"("user_id", "status");

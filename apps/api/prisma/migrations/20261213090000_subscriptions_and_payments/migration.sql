-- CreateEnum
CREATE TYPE "subscription_status" AS ENUM ('pending_payment', 'active', 'past_due', 'canceled');

-- CreateEnum
CREATE TYPE "subscription_end_reason" AS ENUM ('payment_failed', 'canceled_by_owner', 'renewal_failed', 'package_ended', 'refunded', 'chargeback', 'account_deleted');

-- CreateEnum
CREATE TYPE "payment_kind" AS ENUM ('charge', 'refund');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('pending', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "payment_purpose" AS ENUM ('subscription_start', 'renewal');

-- CreateEnum
CREATE TYPE "refund_request_status" AS ENUM ('requested', 'refunded', 'refused');

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "status" "subscription_status" NOT NULL,
    "package_id" UUID NOT NULL,
    "period" "billing_period" NOT NULL,
    "period_ends_at" TIMESTAMP(3),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "scheduled_package_id" UUID,
    "scheduled_period" "billing_period",
    "retries" INTEGER NOT NULL DEFAULT 0,
    "next_retry_at" TIMESTAMP(3),
    "notice_sent_for" INTEGER,
    "start_key" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "activated_at" TIMESTAMP(3),
    "canceled_at" TIMESTAMP(3),
    "end_reason" "subscription_end_reason",

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_periods" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "package_version_id" UUID NOT NULL,
    "period" "billing_period" NOT NULL,
    "region" "price_region" NOT NULL,
    "currency" "currency" NOT NULL,
    "amount" INTEGER NOT NULL,
    "name" JSONB NOT NULL,
    "limits" JSONB NOT NULL,
    "rollover_enabled" BOOLEAN NOT NULL,
    "rollover_cap" INTEGER,
    "payment_id" UUID NOT NULL,

    CONSTRAINT "subscription_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "account_id" UUID,
    "subscription_id" UUID,
    "kind" "payment_kind" NOT NULL,
    "purpose" "payment_purpose",
    "refund_of_id" UUID,
    "slot" "price_region" NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" "currency" NOT NULL,
    "status" "payment_status" NOT NULL,
    "failure_code" TEXT,
    "package_version_id" UUID,
    "billing_period" "billing_period",
    "card_brand" TEXT,
    "card_last4" TEXT,
    "card_country" CHAR(2),
    "simulated" BOOLEAN NOT NULL,
    "receipt_number" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_cards" (
    "account_id" UUID NOT NULL,
    "slot" "price_region" NOT NULL,
    "provider" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "country" CHAR(2) NOT NULL,
    "saved_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_cards_pkey" PRIMARY KEY ("account_id","slot")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "provider" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("provider","event_id")
);

-- CreateTable
CREATE TABLE "refund_requests" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "requested_by_id" UUID,
    "reason" TEXT NOT NULL,
    "status" "refund_request_status" NOT NULL,
    "amount" INTEGER,
    "staff_reason" TEXT,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "refund_payment_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refund_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_counters" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL,

    CONSTRAINT "receipt_counters_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE INDEX "subscriptions_status_period_ends_at_idx" ON "subscriptions"("status", "period_ends_at");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_account_id_start_key_key" ON "subscriptions"("account_id", "start_key");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_periods_payment_id_key" ON "subscription_periods"("payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_periods_subscription_id_number_key" ON "subscription_periods"("subscription_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_receipt_number_key" ON "payments"("receipt_number");

-- CreateIndex
CREATE INDEX "payments_account_id_created_at_idx" ON "payments"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "payments_status_created_at_idx" ON "payments"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_provider_payment_id_key" ON "payments"("provider", "provider_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_requests_refund_payment_id_key" ON "refund_requests"("refund_payment_id");

-- CreateIndex
CREATE INDEX "refund_requests_status_created_at_idx" ON "refund_requests"("status", "created_at");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_scheduled_package_id_fkey" FOREIGN KEY ("scheduled_package_id") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_periods" ADD CONSTRAINT "subscription_periods_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_periods" ADD CONSTRAINT "subscription_periods_package_version_id_fkey" FOREIGN KEY ("package_version_id") REFERENCES "package_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_periods" ADD CONSTRAINT "subscription_periods_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_of_id_fkey" FOREIGN KEY ("refund_of_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_package_version_id_fkey" FOREIGN KEY ("package_version_id") REFERENCES "package_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_cards" ADD CONSTRAINT "saved_cards_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_refund_payment_id_fkey" FOREIGN KEY ("refund_payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- One live subscription per account; one open refund request per payment.
CREATE UNIQUE INDEX "subscriptions_one_live" ON "subscriptions" ("account_id") WHERE "status" IN ('pending_payment', 'active', 'past_due');
CREATE UNIQUE INDEX "refund_requests_one_open" ON "refund_requests" ("payment_id") WHERE "status" = 'requested';

-- The database keeps the money rules too.
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amount" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_currency_check" CHECK (("slot" = 'egypt' AND "currency" = 'EGP') OR ("slot" = 'global' AND "currency" = 'USD'));
ALTER TABLE "payments" ADD CONSTRAINT "payments_kind_check" CHECK (
    ("kind" = 'charge' AND "refund_of_id" IS NULL AND "purpose" IS NOT NULL AND "package_version_id" IS NOT NULL AND "billing_period" IS NOT NULL)
    OR ("kind" = 'refund' AND "refund_of_id" IS NOT NULL AND "purpose" IS NULL));
ALTER TABLE "subscription_periods" ADD CONSTRAINT "subscription_periods_amount_check" CHECK ("amount" > 0 AND "ends_at" > "starts_at");
ALTER TABLE "subscription_periods" ADD CONSTRAINT "subscription_periods_currency_check" CHECK (("region" = 'egypt' AND "currency" = 'EGP') OR ("region" = 'global' AND "currency" = 'USD'));
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_scheduled_check" CHECK (("scheduled_package_id" IS NULL) = ("scheduled_period" IS NULL));
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_decision_check" CHECK (
    ("status" = 'requested' AND "decided_at" IS NULL AND "amount" IS NULL)
    OR ("status" = 'refunded' AND "decided_at" IS NOT NULL AND "amount" > 0 AND "refund_payment_id" IS NOT NULL)
    OR ("status" = 'refused' AND "decided_at" IS NOT NULL AND "amount" IS NULL AND "staff_reason" IS NOT NULL));

-- Payments are append-only: never deleted; what was charged never changes; a settled status stays.
-- Links may go (account purge sets account_id and subscription_id to null).
CREATE FUNCTION "payments_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'payments are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NEW."kind" IS DISTINCT FROM OLD."kind" OR NEW."amount" IS DISTINCT FROM OLD."amount" OR NEW."currency" IS DISTINCT FROM OLD."currency"
        OR NEW."slot" IS DISTINCT FROM OLD."slot" OR NEW."provider" IS DISTINCT FROM OLD."provider" OR NEW."refund_of_id" IS DISTINCT FROM OLD."refund_of_id"
        OR NEW."package_version_id" IS DISTINCT FROM OLD."package_version_id" OR NEW."billing_period" IS DISTINCT FROM OLD."billing_period"
        OR NEW."created_at" IS DISTINCT FROM OLD."created_at" OR NEW."simulated" IS DISTINCT FROM OLD."simulated"
        OR (OLD."status" <> 'pending' AND NEW."status" IS DISTINCT FROM OLD."status")
        OR (OLD."account_id" IS NOT NULL AND NEW."account_id" IS DISTINCT FROM OLD."account_id" AND NEW."account_id" IS NOT NULL)
        OR (OLD."receipt_number" IS NOT NULL AND NEW."receipt_number" IS DISTINCT FROM OLD."receipt_number") THEN
        RAISE EXCEPTION 'payments are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "payments_append_only" BEFORE UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION "payments_append_only"();

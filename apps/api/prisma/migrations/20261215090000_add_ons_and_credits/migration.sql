-- CreateEnum
CREATE TYPE "credit_entry_kind" AS ENUM ('monthly_reset', 'pack_bought', 'pack_removed', 'spent');

-- AlterEnum
ALTER TYPE "payment_purpose" ADD VALUE 'add_on';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "add_on_credits" INTEGER,
ADD COLUMN     "add_on_feature" "limit_feature",
ADD COLUMN     "add_on_quantity" INTEGER,
ADD COLUMN     "purchase_key" TEXT;

-- CreateTable
CREATE TABLE "add_on_settings" (
    "id" TEXT NOT NULL,
    "prices" JSONB NOT NULL,
    "credit_pack_size" INTEGER,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "add_on_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_add_ons" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "feature" "limit_feature" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "credits" INTEGER,
    "payment_id" UUID NOT NULL,
    "bought_at" TIMESTAMP(3) NOT NULL,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "account_add_ons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_balances" (
    "account_id" UUID NOT NULL,
    "allowance" INTEGER,
    "monthly" INTEGER NOT NULL DEFAULT 0,
    "packs" INTEGER NOT NULL DEFAULT 0,
    "anchor_at" TIMESTAMP(3),
    "next_reset_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_balances_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "credit_entries" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "kind" "credit_entry_kind" NOT NULL,
    "monthly_delta" INTEGER NOT NULL,
    "packs_delta" INTEGER NOT NULL,
    "monthly_after" INTEGER NOT NULL,
    "packs_after" INTEGER NOT NULL,
    "payment_id" UUID,
    "detail" JSONB,

    CONSTRAINT "credit_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_add_ons_payment_id_key" ON "account_add_ons"("payment_id");

-- CreateIndex
CREATE INDEX "account_add_ons_account_id_idx" ON "account_add_ons"("account_id");

-- CreateIndex
CREATE INDEX "credit_balances_next_reset_at_idx" ON "credit_balances"("next_reset_at");

-- CreateIndex
CREATE INDEX "credit_entries_account_id_at_idx" ON "credit_entries"("account_id", "at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_account_id_purchase_key_key" ON "payments"("account_id", "purchase_key");

-- AddForeignKey
ALTER TABLE "account_add_ons" ADD CONSTRAINT "account_add_ons_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_add_ons" ADD CONSTRAINT "account_add_ons_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_balances" ADD CONSTRAINT "credit_balances_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_entries" ADD CONSTRAINT "credit_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Checks (add-ons-and-credits.md): one settings row; counts and balances never below what they mean.
ALTER TABLE "add_on_settings" ADD CONSTRAINT "add_on_settings_id_check" CHECK ("id" = 'product');
ALTER TABLE "add_on_settings" ADD CONSTRAINT "add_on_settings_pack_size_check" CHECK ("credit_pack_size" IS NULL OR "credit_pack_size" > 0);
ALTER TABLE "account_add_ons" ADD CONSTRAINT "account_add_ons_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "account_add_ons" ADD CONSTRAINT "account_add_ons_credits_check" CHECK (("feature" = 'aiCredits') = ("credits" IS NOT NULL) AND ("credits" IS NULL OR "credits" > 0));
ALTER TABLE "credit_balances" ADD CONSTRAINT "credit_balances_amounts_check" CHECK ("monthly" >= 0 AND "packs" >= 0 AND ("allowance" IS NULL OR "allowance" >= 0));
ALTER TABLE "credit_entries" ADD CONSTRAINT "credit_entries_after_check" CHECK ("monthly_after" >= 0 AND "packs_after" >= 0);
-- A charge pays for a subscription period or an add-on, never both; refunds as before.
ALTER TABLE "payments" DROP CONSTRAINT "payments_kind_check";
ALTER TABLE "payments" ADD CONSTRAINT "payments_kind_check" CHECK (
    ("kind" = 'charge' AND "refund_of_id" IS NULL AND "purpose" <> 'add_on' AND "package_version_id" IS NOT NULL AND "billing_period" IS NOT NULL AND "add_on_feature" IS NULL)
    OR ("kind" = 'charge' AND "refund_of_id" IS NULL AND "purpose" = 'add_on' AND "add_on_feature" IS NOT NULL AND "add_on_quantity" > 0 AND "purchase_key" IS NOT NULL AND "subscription_id" IS NULL AND "package_version_id" IS NULL)
    OR ("kind" = 'refund' AND "refund_of_id" IS NOT NULL AND "purpose" IS NULL));

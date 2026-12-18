-- Renewing lines (docs/features/billing/renewing-lines.md): paid slots for extra workspaces and
-- for websites, renewed with the plan. Additive: nothing that exists changes meaning.

-- A line bought in the middle of a period.
ALTER TYPE "payment_purpose" ADD VALUE 'line';

-- CreateEnum
CREATE TYPE "line_feature" AS ENUM ('workspaces', 'websites');

-- How many websites a package covers, copied onto each paid period like the limits.
ALTER TABLE "package_versions" ADD COLUMN "websites_covered" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscription_periods" ADD COLUMN "websites_covered" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "package_versions" ADD CONSTRAINT "package_versions_websites_covered_check" CHECK ("websites_covered" >= 0);

-- Monthly prices of the lines, beside the one-time add-on prices.
ALTER TABLE "add_on_settings" ADD COLUMN "line_prices" JSONB NOT NULL DEFAULT '{}';

-- A workspace's place in the bill.
ALTER TABLE "workspaces" ADD COLUMN "locked_at" TIMESTAMP(3),
ADD COLUMN "website_on_at" TIMESTAMP(3),
ADD COLUMN "keep_at_renewal" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "website_keep_at_renewal" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "subscription_lines" (
    "id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "feature" "line_feature" NOT NULL,
    "monthly_price" INTEGER NOT NULL,
    "currency" "currency" NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "paid_until" TIMESTAMP(3) NOT NULL,
    "renews" BOOLEAN NOT NULL DEFAULT true,
    "ended_at" TIMESTAMP(3),
    "payment_id" UUID NOT NULL,

    CONSTRAINT "subscription_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_lines_monthly_price_check" CHECK ("monthly_price" > 0)
);

-- CreateTable
CREATE TABLE "payment_lines" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "feature" "line_feature",
    "amount" INTEGER NOT NULL,
    "monthly_price" INTEGER,
    "days" INTEGER,
    "workspace_name" TEXT,

    CONSTRAINT "payment_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_lines_amount_check" CHECK ("amount" >= 0)
);

-- CreateIndex
CREATE INDEX "subscription_lines_subscription_id_feature_ended_at_idx" ON "subscription_lines"("subscription_id", "feature", "ended_at");
CREATE INDEX "subscription_lines_payment_id_idx" ON "subscription_lines"("payment_id");
CREATE INDEX "payment_lines_payment_id_idx" ON "payment_lines"("payment_id");

-- AddForeignKey
ALTER TABLE "subscription_lines" ADD CONSTRAINT "subscription_lines_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payment_lines" ADD CONSTRAINT "payment_lines_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

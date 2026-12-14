-- The gate before any paid AI model (plan 08, step 0): a daily cap, the provider balance, staff alerts.
ALTER TABLE "ai_settings" ADD COLUMN "daily_cap_micro_usd" BIGINT, ADD COLUMN "balance_alert_micro_usd" BIGINT;

CREATE TABLE "ai_daily_spend" (
    "day" DATE NOT NULL,
    "cost_micro_usd" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_daily_spend_pkey" PRIMARY KEY ("day")
);

CREATE TABLE "ai_account_balances" (
    "provider" TEXT NOT NULL,
    "balance_micro_usd" BIGINT NOT NULL,
    "checked_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_account_balances_pkey" PRIMARY KEY ("provider")
);

CREATE TABLE "staff_alerts" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "detail" JSONB,
    "raised_at" TIMESTAMP(3) NOT NULL,
    "emailed_at" TIMESTAMP(3),
    "dismissed_at" TIMESTAMP(3),
    "dismissed_by_id" UUID,

    CONSTRAINT "staff_alerts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "staff_alerts_key_key" ON "staff_alerts"("key");
CREATE INDEX "staff_alerts_dismissed_at_raised_at_idx" ON "staff_alerts"("dismissed_at", "raised_at" DESC);

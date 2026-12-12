-- Trial and limits (docs/features/billing/trial-and-limits.md).

CREATE TYPE "limit_feature" AS ENUM ('users', 'workspaces', 'aiCredits');

-- Null on every existing account: they get a trial the next time the trial setting is on.
ALTER TABLE "accounts" ADD COLUMN "trial_decided_at" TIMESTAMP(3);

CREATE TABLE "trial_settings" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "days" INTEGER NOT NULL,
    "limits" JSONB NOT NULL,
    "card" JSONB NOT NULL,
    "show_on_landing" BOOLEAN NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "trial_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trial_settings_one_row" CHECK ("id" = 'product'),
    CONSTRAINT "trial_settings_days" CHECK ("days" BETWEEN 1 AND 365)
);

CREATE TABLE "account_trials" (
    "account_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "days" INTEGER NOT NULL,
    "limits" JSONB NOT NULL,
    "replaced_at" TIMESTAMP(3),
    "notice_sent_for" TIMESTAMP(3),
    "ended_email_at" TIMESTAMP(3),

    CONSTRAINT "account_trials_pkey" PRIMARY KEY ("account_id"),
    CONSTRAINT "account_trials_ends_after_start" CHECK ("ends_at" > "starts_at")
);

CREATE INDEX "account_trials_ends_at_idx" ON "account_trials"("ends_at");

ALTER TABLE "account_trials" ADD CONSTRAINT "account_trials_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "trial_claims" (
    "email_hash" TEXT NOT NULL,
    "claimed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trial_claims_pkey" PRIMARY KEY ("email_hash")
);

CREATE TABLE "account_limit_overrides" (
    "account_id" UUID NOT NULL,
    "feature" "limit_feature" NOT NULL,
    "limit" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "set_by_id" UUID NOT NULL,
    "set_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_limit_overrides_pkey" PRIMARY KEY ("account_id", "feature")
);

ALTER TABLE "account_limit_overrides" ADD CONSTRAINT "account_limit_overrides_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

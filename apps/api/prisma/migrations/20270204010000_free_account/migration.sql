-- No trial (decided 2026-12-21, billing/free-account.md): an account without a plan is the free
-- account. It gets AI credits once, at activation, as staff set them; once per owner email.
DROP TABLE "account_trials";
DROP TABLE "trial_settings";

ALTER TABLE "trial_claims" RENAME TO "free_credit_claims";
ALTER TABLE "free_credit_claims" RENAME CONSTRAINT "trial_claims_pkey" TO "free_credit_claims_pkey";

ALTER TABLE "accounts" RENAME COLUMN "trial_decided_at" TO "free_credits_decided_at";

CREATE TABLE "free_account_settings" (
    "id" TEXT NOT NULL,
    "ai_credits" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "free_account_settings_pkey" PRIMARY KEY ("id")
);

ALTER TYPE "credit_entry_kind" ADD VALUE 'free_given';

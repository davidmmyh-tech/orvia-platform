-- The plan an owner chose and has not paid for (docs/features/billing/customize-a-plan.md): one row
-- per account at most, no price. Extra websites chosen on the landing join the pending sign-up.
-- Additive: nothing that exists changes.

CREATE TABLE "chosen_plans" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "package_key" TEXT NOT NULL,
    "period" "billing_period" NOT NULL,
    "workspaces" INTEGER NOT NULL,
    "websites" INTEGER NOT NULL,
    "credit_blocks" INTEGER NOT NULL,
    "chosen_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chosen_plans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "chosen_plans_account_id_key" ON "chosen_plans"("account_id");
CREATE INDEX "chosen_plans_chosen_at_idx" ON "chosen_plans"("chosen_at");

ALTER TABLE "chosen_plans" ADD CONSTRAINT "chosen_plans_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pending_signups" ADD COLUMN "plan_websites" INTEGER;

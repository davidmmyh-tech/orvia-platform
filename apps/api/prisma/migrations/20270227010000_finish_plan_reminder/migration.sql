-- When the owner was emailed about a plan chosen and not paid for (docs/features/billing/customize-a-plan.md,
-- Finish your plan): once at most. Additive: nothing that exists changes.

ALTER TABLE "chosen_plans" ADD COLUMN "reminded_at" TIMESTAMP(3);

-- The look of a campaign (docs/features/plan-and-tasks.md, The look): one for every picture and
-- video made for it. Empty: a plan from before looks, whose pieces have none.
ALTER TABLE "campaign_plans" ADD COLUMN     "style" TEXT NOT NULL DEFAULT '';

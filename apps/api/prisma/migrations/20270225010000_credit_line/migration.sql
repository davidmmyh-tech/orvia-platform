-- Extra monthly AI credits as a renewing line (docs/features/billing/renewing-lines.md, Extra
-- credits): one line per block, charged and renewed with the plan. Additive: nothing that exists
-- changes meaning.

ALTER TYPE "line_feature" ADD VALUE 'aiCredits';

-- Credits in one block, set by staff beside the monthly price (`line_prices`). Null: not sold.
ALTER TABLE "add_on_settings" ADD COLUMN "credit_block_size" INTEGER;
ALTER TABLE "add_on_settings" ADD CONSTRAINT "add_on_settings_credit_block_size_check" CHECK ("credit_block_size" > 0);

-- The block's size as it was charged, on what the subscription holds and on the receipt.
ALTER TABLE "subscription_lines" ADD COLUMN "credits" INTEGER;
ALTER TABLE "subscription_lines" ADD CONSTRAINT "subscription_lines_credits_check" CHECK ("credits" > 0);
ALTER TABLE "payment_lines" ADD COLUMN "credits" INTEGER;
ALTER TABLE "payment_lines" ADD CONSTRAINT "payment_lines_credits_check" CHECK ("credits" > 0);

-- Blocks the owner chose for the next period. Null: as many as now.
ALTER TABLE "subscriptions" ADD COLUMN "next_credit_blocks" INTEGER;
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_next_credit_blocks_check" CHECK ("next_credit_blocks" >= 0);

-- Extras chosen on the landing with the plan, kept with the sign-up until its email is confirmed.
ALTER TABLE "pending_signups" ADD COLUMN "plan_workspaces" INTEGER,
ADD COLUMN "plan_credit_blocks" INTEGER;

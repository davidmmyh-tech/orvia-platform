-- A plan staff gave costs nothing (docs/features/billing/given-plans.md): 0 for one of those and for
-- nothing else, so a real payment of 0 is still refused.
ALTER TABLE "payments" DROP CONSTRAINT "payments_amount_check";
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK (("provider" = 'staff') = ("amount" = 0) AND "amount" >= 0);
ALTER TABLE "subscription_periods" DROP CONSTRAINT "subscription_periods_amount_check";
ALTER TABLE "subscription_periods" ADD CONSTRAINT "subscription_periods_amount_check" CHECK ("amount" >= 0 AND "ends_at" > "starts_at");

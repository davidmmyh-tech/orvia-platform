-- The package and period chosen on the landing, kept with a sign-up until its link is opened.
ALTER TABLE "pending_signups" ADD COLUMN "plan_package_key" TEXT, ADD COLUMN "plan_period" "billing_period";

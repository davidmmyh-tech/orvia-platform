-- A plan staff gave an account, free (docs/features/billing/given-plans.md).
ALTER TYPE "subscription_end_reason" ADD VALUE 'ended_by_staff';
ALTER TABLE "subscriptions" ADD COLUMN "given_by_id" UUID, ADD COLUMN "given_reason" TEXT;

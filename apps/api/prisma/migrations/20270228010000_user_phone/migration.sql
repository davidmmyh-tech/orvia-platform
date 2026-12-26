-- A person's own mobile, optional, asked at sign-up (docs/features/customer-accounts/sign-up-and-sign-in.md).
-- Additive: nothing that exists changes.

ALTER TABLE "pending_signups" ADD COLUMN "phone" TEXT;
ALTER TABLE "users" ADD COLUMN "phone" TEXT;

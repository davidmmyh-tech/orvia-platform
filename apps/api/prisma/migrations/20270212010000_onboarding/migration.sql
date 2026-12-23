-- Onboarding (docs/features/onboarding.md): an account opened from now on is set up before it is used.
-- Accounts that exist keep NULL in onboarding_from, so they never onboard.
ALTER TABLE "accounts" ADD COLUMN "onboarding_from" TIMESTAMP(3);
ALTER TABLE "accounts" ADD COLUMN "onboarding_workspace_id" UUID;
ALTER TABLE "accounts" ADD COLUMN "intro_seen_at" TIMESTAMP(3);
ALTER TABLE "accounts" ADD COLUMN "onboarded_at" TIMESTAMP(3);

ALTER TABLE "accounts" ADD CONSTRAINT "accounts_onboarding_workspace_id_fkey" FOREIGN KEY ("onboarding_workspace_id") REFERENCES "workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The admin's numbers count the accounts still onboarding.
CREATE INDEX "accounts_onboarding_idx" ON "accounts"("onboarding_from") WHERE "onboarded_at" IS NULL AND "onboarding_from" IS NOT NULL;

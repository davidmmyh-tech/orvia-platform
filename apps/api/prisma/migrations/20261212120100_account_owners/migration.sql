-- Each account's single admin becomes its owner. No user administers two accounts before
-- launch, so the one-account-per-owner index holds; it fails loudly if that ever changes.
UPDATE "account_members" SET "role" = 'owner' WHERE "role" = 'admin';

DROP INDEX "account_members_one_admin";

-- Exactly one owner per account (the sign-up creates it; nothing moves it).
CREATE UNIQUE INDEX "account_members_one_owner" ON "account_members"("account_id") WHERE "role" = 'owner';

-- A user owns at most one account.
CREATE UNIQUE INDEX "account_members_owns_one" ON "account_members"("user_id") WHERE "role" = 'owner';

-- AlterTable
ALTER TABLE "account_deletions" ADD COLUMN "with_user" BOOLEAN NOT NULL DEFAULT false;

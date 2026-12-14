-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "credit_entry_kind" ADD VALUE 'gifted';
ALTER TYPE "credit_entry_kind" ADD VALUE 'gift_removed';

-- CreateTable
CREATE TABLE "account_gifts" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "feature" "limit_feature" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "message" TEXT,
    "given_by_id" UUID NOT NULL,
    "given_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" UUID,
    "revoke_reason" TEXT,
    "taken_back" INTEGER,

    CONSTRAINT "account_gifts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_gifts_account_id_idx" ON "account_gifts"("account_id");

-- AddForeignKey
ALTER TABLE "account_gifts" ADD CONSTRAINT "account_gifts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


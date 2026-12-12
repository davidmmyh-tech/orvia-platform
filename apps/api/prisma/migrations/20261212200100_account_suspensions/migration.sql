-- CreateEnum
CREATE TYPE "account_suspension_reason" AS ENUM ('payment_issue', 'terms_violation', 'security_review', 'other');

-- CreateTable
CREATE TABLE "account_suspensions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "reason" "account_suspension_reason" NOT NULL,
    "message" TEXT,
    "suspended_at" TIMESTAMP(3) NOT NULL,
    "suspended_by_id" UUID NOT NULL,
    "lifted_at" TIMESTAMP(3),
    "lifted_by_id" UUID,

    CONSTRAINT "account_suspensions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "account_suspensions_account_id_idx" ON "account_suspensions"("account_id");

-- AddForeignKey
ALTER TABLE "account_suspensions" ADD CONSTRAINT "account_suspensions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- At most one active suspension per account.
CREATE UNIQUE INDEX "account_suspensions_one_active" ON "account_suspensions"("account_id") WHERE "lifted_at" IS NULL;

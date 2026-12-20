-- Shopper accounts (docs/features/commerce/shopper-accounts.md): an account per store and email,
-- its saved addresses, and a signed-in shopper's cart tied to the account. Additive.

-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "shopper_id" UUID;

-- CreateTable
CREATE TABLE "shopper_accounts" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "last_signed_in_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shopper_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shopper_addresses" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "address" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shopper_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shopper_accounts_store_id_email_key" ON "shopper_accounts"("store_id", "email");

-- CreateIndex
CREATE INDEX "shopper_addresses_account_id_idx" ON "shopper_addresses"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "carts_shopper_id_key" ON "carts"("shopper_id");

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_shopper_id_fkey" FOREIGN KEY ("shopper_id") REFERENCES "shopper_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shopper_accounts" ADD CONSTRAINT "shopper_accounts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shopper_addresses" ADD CONSTRAINT "shopper_addresses_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "shopper_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A store's discounts (docs/features/commerce/discounts.md): the discount, the products it is on, each order's use, and the order's copy of what it took off.
-- CreateEnum
CREATE TYPE "discount_kind" AS ENUM ('code', 'automatic');

-- CreateEnum
CREATE TYPE "discount_value_kind" AS ENUM ('percent', 'fixed');

-- CreateEnum
CREATE TYPE "discount_target" AS ENUM ('order', 'products');



-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "discount_code" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "discount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "discount_copy" JSONB;

-- CreateTable
CREATE TABLE "discounts" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "kind" "discount_kind" NOT NULL,
    "code" TEXT,
    "name" JSONB NOT NULL,
    "value_kind" "discount_value_kind" NOT NULL,
    "value" INTEGER NOT NULL,
    "target" "discount_target" NOT NULL,
    "minimum_subtotal" INTEGER,
    "usage_limit" INTEGER,
    "used" INTEGER NOT NULL DEFAULT 0,
    "once_per_shopper" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3),
    "ended_at" TIMESTAMP(3),
    "start_seen_at" TIMESTAMP(3),
    "end_seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discount_products" (
    "discount_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,

    CONSTRAINT "discount_products_pkey" PRIMARY KEY ("discount_id","product_id")
);

-- CreateTable
CREATE TABLE "discount_uses" (
    "id" UUID NOT NULL,
    "discount_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "shopper_key" TEXT,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discount_uses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discounts_store_id_created_at_idx" ON "discounts"("store_id", "created_at");

-- CreateIndex
CREATE INDEX "discounts_starts_at_idx" ON "discounts"("starts_at");

-- CreateIndex
CREATE INDEX "discounts_ends_at_idx" ON "discounts"("ends_at");

-- CreateIndex
CREATE UNIQUE INDEX "discounts_store_id_code_key" ON "discounts"("store_id", "code");

-- CreateIndex
CREATE INDEX "discount_products_product_id_idx" ON "discount_products"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "discount_uses_order_id_key" ON "discount_uses"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "discount_uses_discount_id_shopper_key_key" ON "discount_uses"("discount_id", "shopper_key");

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_products" ADD CONSTRAINT "discount_products_discount_id_fkey" FOREIGN KEY ("discount_id") REFERENCES "discounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_products" ADD CONSTRAINT "discount_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_uses" ADD CONSTRAINT "discount_uses_discount_id_fkey" FOREIGN KEY ("discount_id") REFERENCES "discounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_uses" ADD CONSTRAINT "discount_uses_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;


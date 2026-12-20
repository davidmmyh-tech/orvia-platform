-- Cart, shipping and orders (docs/features/commerce/checkout.md). Additive: new tables and one nullable column.

-- CreateEnum
CREATE TYPE "shipping_kind" AS ENUM ('delivery', 'pickup');

-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('received', 'approved', 'shipped', 'delivered', 'cancelled', 'declined', 'refused_at_delivery', 'returned');

-- CreateEnum
CREATE TYPE "order_payment_status" AS ENUM ('unpaid', 'paid', 'refunded');

-- CreateEnum
CREATE TYPE "order_channel" AS ENUM ('website', 'chat');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('cash');

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "order_chat_phone" TEXT;

-- CreateTable
CREATE TABLE "shipping_ways" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "kind" "shipping_kind" NOT NULL,
    "position" INTEGER NOT NULL,
    "name" JSONB NOT NULL,
    "price" INTEGER NOT NULL,
    "free_over" INTEGER,
    "zones" TEXT[],
    "delivery_time" JSONB NOT NULL,
    "pickup_address" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipping_ways_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carts" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "touched_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_lines" (
    "id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "order_status" NOT NULL DEFAULT 'received',
    "payment_status" "order_payment_status" NOT NULL DEFAULT 'unpaid',
    "payment_method" "payment_method" NOT NULL DEFAULT 'cash',
    "channel" "order_channel" NOT NULL,
    "language" TEXT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "shipping" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "shopper_name" TEXT NOT NULL,
    "shopper_phone" TEXT NOT NULL,
    "shopper_email" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "shipping_way" JSONB NOT NULL,
    "address" JSONB,
    "tracking_token_hash" TEXT NOT NULL,
    "placed_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_lines" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" JSONB NOT NULL,
    "options" JSONB NOT NULL,
    "sku" TEXT,
    "unit_price" INTEGER NOT NULL,
    "unit_cost" INTEGER,
    "quantity" INTEGER NOT NULL,
    "line_total" INTEGER NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '[]',
    "fulfilled_quantity" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_placings" (
    "store_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "order_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_placings_pkey" PRIMARY KEY ("store_id","key")
);

-- CreateIndex
CREATE INDEX "shipping_ways_store_id_position_idx" ON "shipping_ways"("store_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "carts_token_hash_key" ON "carts"("token_hash");

-- CreateIndex
CREATE INDEX "carts_touched_at_idx" ON "carts"("touched_at");

-- CreateIndex
CREATE INDEX "cart_lines_cart_id_created_at_idx" ON "cart_lines"("cart_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_tracking_token_hash_key" ON "orders"("tracking_token_hash");

-- CreateIndex
CREATE INDEX "orders_store_id_placed_at_idx" ON "orders"("store_id", "placed_at");

-- CreateIndex
CREATE INDEX "orders_store_id_shopper_phone_placed_at_idx" ON "orders"("store_id", "shopper_phone", "placed_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_store_id_reference_key" ON "orders"("store_id", "reference");

-- CreateIndex
CREATE INDEX "order_lines_order_id_position_idx" ON "order_lines"("order_id", "position");

-- CreateIndex
CREATE INDEX "order_lines_variant_id_idx" ON "order_lines"("variant_id");

-- CreateIndex
CREATE INDEX "order_placings_created_at_idx" ON "order_placings"("created_at");

-- AddForeignKey
ALTER TABLE "shipping_ways" ADD CONSTRAINT "shipping_ways_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_lines" ADD CONSTRAINT "cart_lines_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_lines" ADD CONSTRAINT "cart_lines_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


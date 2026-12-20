-- CreateEnum
CREATE TYPE "store_gateway_state" AS ENUM ('working', 'stopped');

-- CreateEnum
CREATE TYPE "order_payment_state" AS ENUM ('starting', 'pending', 'paid', 'failed', 'expired', 'refunded');

-- AlterEnum
ALTER TYPE "order_status" ADD VALUE 'awaiting_payment';

-- AlterEnum
ALTER TYPE "payment_method" ADD VALUE 'online';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "held_at_placing" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "store_gateways" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "gateway" TEXT NOT NULL,
    "keys" TEXT NOT NULL,
    "shown" JSONB NOT NULL,
    "simulated" BOOLEAN NOT NULL,
    "state" "store_gateway_state" NOT NULL DEFAULT 'working',
    "connected_at" TIMESTAMP(3) NOT NULL,
    "checked_at" TIMESTAMP(3) NOT NULL,
    "stopped_at" TIMESTAMP(3),

    CONSTRAINT "store_gateways_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_payments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "gateway" TEXT NOT NULL,
    "gateway_payment_id" TEXT,
    "pay_url" TEXT,
    "cart_id" UUID,
    "amount" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "state" "order_payment_state" NOT NULL DEFAULT 'starting',
    "hold_until" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "order_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_gateway_messages" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "gateway" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_gateway_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "store_gateways_store_id_key" ON "store_gateways"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_payments_order_id_key" ON "order_payments"("order_id");

-- CreateIndex
CREATE INDEX "order_payments_state_hold_until_idx" ON "order_payments"("state", "hold_until");

-- CreateIndex
CREATE INDEX "order_payments_store_id_created_at_idx" ON "order_payments"("store_id", "created_at");

-- CreateIndex
CREATE INDEX "store_gateway_messages_received_at_idx" ON "store_gateway_messages"("received_at");

-- CreateIndex
CREATE UNIQUE INDEX "store_gateway_messages_store_id_gateway_message_id_key" ON "store_gateway_messages"("store_id", "gateway", "message_id");

-- AddForeignKey
ALTER TABLE "store_gateways" ADD CONSTRAINT "store_gateways_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_payments" ADD CONSTRAINT "order_payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_gateway_messages" ADD CONSTRAINT "store_gateway_messages_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

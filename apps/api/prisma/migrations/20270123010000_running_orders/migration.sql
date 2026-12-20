-- CreateEnum
CREATE TYPE "order_event_kind" AS ENUM ('placed', 'status', 'payment', 'edited', 'courier');

-- AlterEnum
ALTER TYPE "order_channel" ADD VALUE 'typed';

-- AlterEnum
ALTER TYPE "stock_reason" ADD VALUE 'order_reserved';
ALTER TYPE "stock_reason" ADD VALUE 'order_released';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "approved_at" TIMESTAMP(3),
ADD COLUMN     "courier" TEXT,
ADD COLUMN     "created_by_id" UUID,
ADD COLUMN     "delivered_at" TIMESTAMP(3),
ADD COLUMN     "ended_at" TIMESTAMP(3),
ADD COLUMN     "merchant_note" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "paid_at" TIMESTAMP(3),
ADD COLUMN     "restocked" BOOLEAN,
ADD COLUMN     "shipped_at" TIMESTAMP(3),
ADD COLUMN     "tracking_number" TEXT;

-- CreateTable
CREATE TABLE "order_events" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "kind" "order_event_kind" NOT NULL,
    "from" TEXT,
    "to" TEXT,
    "by_id" UUID,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_visit_days" (
    "store_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "visits" INTEGER NOT NULL,
    "views" INTEGER NOT NULL,
    "landings" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "store_visit_days_pkey" PRIMARY KEY ("store_id","day")
);

-- CreateIndex
CREATE INDEX "order_events_order_id_at_idx" ON "order_events"("order_id", "at");

-- CreateIndex
CREATE INDEX "orders_store_id_status_placed_at_idx" ON "orders"("store_id", "status", "placed_at");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_by_id_fkey" FOREIGN KEY ("by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_visit_days" ADD CONSTRAINT "store_visit_days_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "order_source_kind" AS ENUM ('direct', 'search', 'link');

-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "touch" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "link_id" UUID,
ADD COLUMN     "source_kind" "order_source_kind";

-- CreateTable
CREATE TABLE "tracked_links" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "channel" "PostChannel" NOT NULL,
    "campaign_id" UUID,
    "campaign_title" TEXT,
    "post_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracked_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_source_days" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "visits" INTEGER NOT NULL,
    "product_views" INTEGER NOT NULL,
    "cart_adds" INTEGER NOT NULL,
    "checkouts" INTEGER NOT NULL,

    CONSTRAINT "store_source_days_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tracked_links_code_key" ON "tracked_links"("code");

-- CreateIndex
CREATE INDEX "tracked_links_campaign_id_idx" ON "tracked_links"("campaign_id");

-- CreateIndex
CREATE INDEX "tracked_links_post_id_idx" ON "tracked_links"("post_id");

-- CreateIndex
CREATE UNIQUE INDEX "tracked_links_store_id_key_key" ON "tracked_links"("store_id", "key");

-- CreateIndex
CREATE INDEX "store_source_days_day_idx" ON "store_source_days"("day");

-- CreateIndex
CREATE UNIQUE INDEX "store_source_days_store_id_day_source_key" ON "store_source_days"("store_id", "day", "source");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "tracked_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_links" ADD CONSTRAINT "tracked_links_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_links" ADD CONSTRAINT "tracked_links_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_links" ADD CONSTRAINT "tracked_links_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_source_days" ADD CONSTRAINT "store_source_days_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "typed_campaign_id" UUID,
ADD COLUMN     "typed_campaign_title" TEXT,
ADD COLUMN     "typed_channel" "PostChannel";

-- CreateTable
CREATE TABLE "campaign_costs" (
    "campaign_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_costs_pkey" PRIMARY KEY ("campaign_id")
);

-- CreateIndex
CREATE INDEX "orders_link_id_idx" ON "orders"("link_id");

-- CreateIndex
CREATE INDEX "orders_typed_campaign_id_idx" ON "orders"("typed_campaign_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_typed_campaign_id_fkey" FOREIGN KEY ("typed_campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_costs" ADD CONSTRAINT "campaign_costs_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;


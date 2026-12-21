-- CreateEnum
CREATE TYPE "store_page_kind" AS ENUM ('campaign', 'extra');

-- CreateTable
CREATE TABLE "store_pages" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "kind" "store_page_kind" NOT NULL,
    "campaign_id" UUID,
    "title" JSONB NOT NULL,
    "description" JSONB NOT NULL,
    "slug" TEXT NOT NULL,
    "in_menu" BOOLEAN NOT NULL DEFAULT false,
    "listed" BOOLEAN NOT NULL DEFAULT true,
    "draft" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "live" JSONB,
    "live_revision" INTEGER,
    "published_at" TIMESTAMP(3),
    "first_published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "store_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "store_pages_campaign_id_idx" ON "store_pages"("campaign_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_pages_store_id_slug_key" ON "store_pages"("store_id", "slug");

-- AddForeignKey
ALTER TABLE "store_pages" ADD CONSTRAINT "store_pages_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_pages" ADD CONSTRAINT "store_pages_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_pages" ADD CONSTRAINT "store_pages_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


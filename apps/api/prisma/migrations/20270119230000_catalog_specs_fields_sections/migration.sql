-- The catalog's specs, buyer fields and formatted sections (docs/features/commerce/catalog.md).
-- CreateEnum
CREATE TYPE "spec_type" AS ENUM ('text', 'number', 'choice');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "specs" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "spec_definitions" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" JSONB NOT NULL,
    "type" "spec_type" NOT NULL,
    "choices" JSONB NOT NULL DEFAULT '[]',
    "filterable" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spec_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_buyer_fields" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" JSONB NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "max_length" INTEGER NOT NULL,

    CONSTRAINT "product_buyer_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_sections" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" JSONB NOT NULL,
    "content" JSONB NOT NULL,

    CONSTRAINT "product_sections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "spec_definitions_store_id_position_idx" ON "spec_definitions"("store_id", "position");

-- CreateIndex
CREATE INDEX "product_buyer_fields_product_id_position_idx" ON "product_buyer_fields"("product_id", "position");

-- CreateIndex
CREATE INDEX "product_sections_product_id_position_idx" ON "product_sections"("product_id", "position");

-- AddForeignKey
ALTER TABLE "spec_definitions" ADD CONSTRAINT "spec_definitions_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_buyer_fields" ADD CONSTRAINT "product_buyer_fields_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_sections" ADD CONSTRAINT "product_sections_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "logo_slot" AS ENUM ('main', 'dark');

-- CreateEnum
CREATE TYPE "photo_label" AS ENUM ('product', 'lifestyle', 'team');

-- CreateEnum
CREATE TYPE "brand_color_role" AS ENUM ('main', 'accent', 'background', 'text', 'other');

-- AlterTable
ALTER TABLE "workspace_files" ADD COLUMN     "logo_slot" "logo_slot",
ADD COLUMN     "photo_label" "photo_label",
ADD COLUMN     "product_id" UUID;

-- CreateTable
CREATE TABLE "workspace_brands" (
    "workspace_id" UUID NOT NULL,
    "heading_font" TEXT,
    "body_font" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "workspace_brands_pkey" PRIMARY KEY ("workspace_id")
);

-- CreateTable
CREATE TABLE "brand_colors" (
    "id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "hex" TEXT NOT NULL,
    "name" TEXT,
    "role" "brand_color_role",
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "brand_colors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "brand_colors_workspace_id_created_at_idx" ON "brand_colors"("workspace_id", "created_at");

-- CreateIndex
CREATE INDEX "workspace_files_product_id_idx" ON "workspace_files"("product_id");

-- AddForeignKey
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "brief_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_brands" ADD CONSTRAINT "workspace_brands_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_brands" ADD CONSTRAINT "workspace_brands_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_colors" ADD CONSTRAINT "brand_colors_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One ready logo per slot in a workspace. A new one replaces the old in a single transaction.
CREATE UNIQUE INDEX "workspace_files_one_logo_per_slot" ON "workspace_files"("workspace_id", "logo_slot") WHERE "status" = 'ready' AND "logo_slot" IS NOT NULL;

-- A slot is a logo's; a label and a product are a photo's.
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_logo_slot_on_logos" CHECK (("kind" = 'logo') = ("logo_slot" IS NOT NULL));
ALTER TABLE "workspace_files" ADD CONSTRAINT "workspace_files_photo_fields_on_photos" CHECK ("kind" = 'photo' OR ("photo_label" IS NULL AND "product_id" IS NULL));

ALTER TABLE "brand_colors" ADD CONSTRAINT "brand_colors_hex_format" CHECK ("hex" ~ '^#[0-9A-F]{6}$');

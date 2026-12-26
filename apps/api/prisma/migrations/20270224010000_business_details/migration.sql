-- How a business is reached and where it is (docs/features/business-details.md; plan 17, stage 7):
-- one row per workspace, made the first time its details are saved. Nothing to backfill.

-- CreateTable
CREATE TABLE "business_details" (
    "workspace_id" UUID NOT NULL,
    "phone" TEXT,
    "whatsapp" TEXT,
    "email" TEXT,
    "governorate" TEXT,
    "area" TEXT,
    "area_text" TEXT,
    "street" TEXT,
    "landmark" TEXT,
    "maps_link" TEXT,
    "hours" JSONB,
    "show_address" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "business_details_pkey" PRIMARY KEY ("workspace_id")
);

-- AddForeignKey
ALTER TABLE "business_details" ADD CONSTRAINT "business_details_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_details" ADD CONSTRAINT "business_details_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

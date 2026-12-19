-- A store's template, and each template's settings as that store saved them (plan 10, stage 5).
ALTER TABLE "stores" ADD COLUMN "template_key" TEXT NOT NULL DEFAULT 'essential';

CREATE TABLE "store_template_settings" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "template_key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "settings" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,
    CONSTRAINT "store_template_settings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "store_template_settings_store_id_template_key_key" ON "store_template_settings"("store_id", "template_key");
ALTER TABLE "store_template_settings" ADD CONSTRAINT "store_template_settings_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_template_settings" ADD CONSTRAINT "store_template_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

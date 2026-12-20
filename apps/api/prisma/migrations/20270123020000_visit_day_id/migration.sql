-- A visit day gets its own id: the retention run deletes rows by id.
ALTER TABLE "store_visit_days" DROP CONSTRAINT "store_visit_days_pkey";
ALTER TABLE "store_visit_days" ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "store_visit_days" ADD CONSTRAINT "store_visit_days_pkey" PRIMARY KEY ("id");
ALTER TABLE "store_visit_days" ALTER COLUMN "id" DROP DEFAULT;
CREATE UNIQUE INDEX "store_visit_days_store_id_day_key" ON "store_visit_days"("store_id", "day");
CREATE INDEX "store_visit_days_day_idx" ON "store_visit_days"("day");

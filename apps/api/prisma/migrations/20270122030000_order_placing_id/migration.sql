-- Placing keys get an id, as every row the retention run deletes has (docs/features/commerce/checkout.md).
-- A store's key stays unique. The table is new and holds at most a day of keys; a row there gets a fresh id.
ALTER TABLE "order_placings" DROP CONSTRAINT "order_placings_pkey",
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD CONSTRAINT "order_placings_pkey" PRIMARY KEY ("id");
ALTER TABLE "order_placings" ALTER COLUMN "id" DROP DEFAULT;

CREATE UNIQUE INDEX "order_placings_store_id_key_key" ON "order_placings"("store_id", "key");

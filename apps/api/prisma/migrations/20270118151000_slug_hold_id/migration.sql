-- A held address gets an id of its own, like every row the retention job removes in batches; the
-- slug stays unique. No hold exists yet outside tests.
ALTER TABLE "store_slug_holds" ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "store_slug_holds" DROP CONSTRAINT "store_slug_holds_pkey";
ALTER TABLE "store_slug_holds" ADD CONSTRAINT "store_slug_holds_pkey" PRIMARY KEY ("id");
ALTER TABLE "store_slug_holds" ALTER COLUMN "id" DROP DEFAULT;
CREATE UNIQUE INDEX "store_slug_holds_slug_key" ON "store_slug_holds"("slug");

-- The public copies of the pictures a public store's pages show (docs/features/sites/pictures.md):
-- one row per store and file, with the blobs made for it.
CREATE TABLE "store_public_pictures" (
    "store_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "names" TEXT[] NOT NULL,
    "keys" TEXT[] NOT NULL,
    "made_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "store_public_pictures_pkey" PRIMARY KEY ("store_id", "file_id")
);
CREATE INDEX "store_public_pictures_keys_idx" ON "store_public_pictures" USING GIN ("keys");
ALTER TABLE "store_public_pictures" ADD CONSTRAINT "store_public_pictures_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

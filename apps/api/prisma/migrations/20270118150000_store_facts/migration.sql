-- The store's own facts (docs/features/sites/store.md). Every workspace has a store; it has no
-- address until it is set up. The only stores before this were stage 1's stand-ins (a slug and
-- nothing else, made by tests): each becomes a store that is not set up.
ALTER TABLE "stores" ALTER COLUMN "slug" DROP NOT NULL;
ALTER TABLE "stores" ADD COLUMN "country" CHAR(2),
    ADD COLUMN "languages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "default_language" TEXT,
    ADD COLUMN "set_up_at" TIMESTAMP(3),
    ADD COLUMN "published_at" TIMESTAMP(3),
    ADD COLUMN "suspended_at" TIMESTAMP(3),
    ADD COLUMN "updated_at" TIMESTAMP(3);
UPDATE "stores" SET "updated_at" = "created_at", "slug" = NULL;
ALTER TABLE "stores" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "stores" ALTER COLUMN "languages" DROP DEFAULT;

-- Set up means all of its first facts at once; and only a store that is set up can be published.
ALTER TABLE "stores" ADD CONSTRAINT "stores_set_up_check" CHECK (
    ("set_up_at" IS NULL AND "slug" IS NULL AND "country" IS NULL AND "default_language" IS NULL AND cardinality("languages") = 0 AND "published_at" IS NULL)
    OR ("set_up_at" IS NOT NULL AND "slug" IS NOT NULL AND "country" IS NOT NULL AND "default_language" IS NOT NULL
        AND cardinality("languages") > 0 AND "languages" <@ ARRAY['en', 'ar']::TEXT[] AND "default_language" = ANY("languages")));

-- A slug a store gave up: held for its account until held_until.
CREATE TABLE "store_slug_holds" (
    "slug" TEXT NOT NULL,
    "account_id" UUID,
    "released_at" TIMESTAMP(3) NOT NULL,
    "held_until" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_slug_holds_pkey" PRIMARY KEY ("slug")
);
CREATE INDEX "store_slug_holds_held_until_idx" ON "store_slug_holds"("held_until");
ALTER TABLE "store_slug_holds" ADD CONSTRAINT "store_slug_holds_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A website staff gave one workspace, beyond what its plan covers (docs/features/sites/store.md).
ALTER TABLE "workspaces" ADD COLUMN "website_given_at" TIMESTAMP(3);

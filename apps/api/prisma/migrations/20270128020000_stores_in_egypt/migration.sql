-- Every store is in Egypt and sells in EGP (plan 14, stage 4): neither is stored any more.
-- Orders and their payments keep their own currency, so each stays self-describing.
ALTER TABLE "stores" DROP CONSTRAINT "stores_set_up_check";
ALTER TABLE "stores" DROP COLUMN "country",
    DROP COLUMN "currency";

-- Set up means all of its first facts at once; and only a store that is set up can be published.
ALTER TABLE "stores" ADD CONSTRAINT "stores_set_up_check" CHECK (
    ("set_up_at" IS NULL AND "slug" IS NULL AND "default_language" IS NULL AND cardinality("languages") = 0 AND "published_at" IS NULL)
    OR ("set_up_at" IS NOT NULL AND "slug" IS NOT NULL AND "default_language" IS NOT NULL
        AND cardinality("languages") > 0 AND "languages" <@ ARRAY['en', 'ar']::TEXT[] AND "default_language" = ANY("languages")));

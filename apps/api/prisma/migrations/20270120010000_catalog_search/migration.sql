-- A store's product lists, as its visitors ask for them (docs/features/commerce/storefront-catalog.md).
-- Indexes only: no row is changed.

-- Search matches titles and SKUs by trigram, in both languages, with no stemming.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "products_title_en_trgm" ON "products" USING GIN (("title"->>'en') gin_trgm_ops);
CREATE INDEX "products_title_ar_trgm" ON "products" USING GIN (("title"->>'ar') gin_trgm_ops);
CREATE INDEX "product_variants_sku_trgm" ON "product_variants" USING GIN ("sku" gin_trgm_ops);

-- A filterable spec is a choice from a list: "the product's values contain this pair".
CREATE INDEX "products_specs_gin" ON "products" USING GIN ("specs" jsonb_path_ops);

-- The products a store shows, newest first.
CREATE INDEX "products_store_shown" ON "products" ("store_id", "published_at" DESC, "id") WHERE "published_at" IS NOT NULL AND "archived_at" IS NULL;

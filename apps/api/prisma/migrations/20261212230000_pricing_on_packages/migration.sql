-- Pricing moves from the CMS to the packages pages (docs/features/billing/packages-and-prices.md):
-- each package holds its landing card, and the section's own text gets its one row.

ALTER TABLE "package_versions" ADD COLUMN "card" JSONB NOT NULL DEFAULT '{"features":[],"cta":{"en":"","ar":""},"highlighted":false}';

CREATE TABLE "pricing_texts" (
    "id" TEXT NOT NULL DEFAULT 'landing',
    "text" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "pricing_texts_pkey" PRIMARY KEY ("id")
);

-- What the CMS pricing entry shows today: its published version, or its draft if never published.
CREATE TEMP TABLE "pricing_source" AS
SELECT COALESCE(
    (SELECT v."content" FROM "content_versions" v JOIN "content_entries" e ON e."key" = v."entry_key"
      WHERE e."key" = 'pricing' AND v."version" = e."published_version"),
    (SELECT "draft" FROM "content_entries" WHERE "key" = 'pricing')
) AS "content";

-- The section's text: everything but the cards.
INSERT INTO "pricing_texts" ("id", "text", "updated_at")
SELECT 'landing', "content" - 'plans', CURRENT_TIMESTAMP FROM "pricing_source"
WHERE "content" IS NOT NULL AND "content" ? 'periods';

-- Each card's copy goes to every version of the package it named.
UPDATE "package_versions" pv
SET "card" = jsonb_build_object(
    'features', COALESCE(plan -> 'features', '[]'::jsonb),
    'cta', COALESCE(plan -> 'cta', '{"en":"","ar":""}'::jsonb),
    'highlighted', COALESCE((plan ->> 'highlighted')::boolean, false))
FROM "packages" p, "pricing_source" s, jsonb_array_elements(COALESCE(s."content" -> 'plans', '[]'::jsonb)) AS plan
WHERE pv."package_id" = p."id" AND plan ->> 'packageKey' = p."key";

-- The CMS no longer edits pricing (its versions go with it).
DELETE FROM "content_entries" WHERE "key" = 'pricing';

DROP TABLE "pricing_source";

ALTER TABLE "package_versions" ALTER COLUMN "card" DROP DEFAULT;

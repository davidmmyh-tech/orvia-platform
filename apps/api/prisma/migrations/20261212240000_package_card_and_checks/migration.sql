-- docs/features/billing/packages-and-prices.md

-- The landing card is display copy, not part of what a package sells: one per package, saved in
-- place, so a copy change no longer makes a new version. Each package keeps its current card.
ALTER TABLE "packages" ADD COLUMN "card" JSONB;
UPDATE "packages" p SET "card" = v."card"
FROM "package_versions" v
WHERE v."package_id" = p."id" AND v."version" = p."current_version";
UPDATE "packages" SET "card" = '{"features":[],"cta":{"en":"","ar":""},"highlighted":false}' WHERE "card" IS NULL;
ALTER TABLE "packages" ALTER COLUMN "card" SET NOT NULL;
ALTER TABLE "package_versions" DROP COLUMN "card";

-- The rules the API applies, kept by the database too (Prisma does not model these; keep them).

-- A region's prices are in its currency.
ALTER TABLE "package_prices" ADD CONSTRAINT "package_prices_region_currency_check"
    CHECK (("region" = 'egypt' AND "currency" = 'EGP') OR ("region" = 'global' AND "currency" = 'USD'));

-- A package is never its own replacement.
ALTER TABLE "packages" ADD CONSTRAINT "packages_replacement_check" CHECK ("replacement_id" <> "id");

-- The pricing section's text is one row.
ALTER TABLE "pricing_texts" ADD CONSTRAINT "pricing_texts_one_row_check" CHECK ("id" = 'landing');

-- A package's current version exists. Checked at commit, since a package and its first version
-- are created in one transaction, the package first.
CREATE FUNCTION "packages_current_version_exists"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM "packages" p WHERE p."id" = NEW."id")
       AND NOT EXISTS (SELECT 1 FROM "package_versions" v WHERE v."package_id" = NEW."id" AND v."version" = NEW."current_version") THEN
        RAISE EXCEPTION 'package % has no version %', NEW."id", NEW."current_version" USING ERRCODE = 'foreign_key_violation';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "packages_current_version_exists"
    AFTER INSERT OR UPDATE OF "current_version" ON "packages"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "packages_current_version_exists"();

-- Rollover on needs a cap. The first version of this check let "on with no cap" through: with a
-- null cap it evaluates to NULL, and a CHECK passes on NULL.
ALTER TABLE "package_versions" DROP CONSTRAINT "package_versions_rollover_cap_check";
ALTER TABLE "package_versions" ADD CONSTRAINT "package_versions_rollover_cap_check"
    CHECK (("rollover_enabled" AND "rollover_cap" IS NOT NULL AND "rollover_cap" > 0) OR (NOT "rollover_enabled" AND "rollover_cap" IS NULL));

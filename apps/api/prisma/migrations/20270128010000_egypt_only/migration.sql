-- Plan 14: Egypt only. One currency (EGP), no price region, no payment slot, no billing country.
-- There is no live data (CLAUDE.md, Status): rows in USD or for the global region are converted or
-- dropped, so local databases keep working.

-- The payments guard is paused for the one-off conversion and rewritten without "slot".
ALTER TABLE "payments" DISABLE TRIGGER "payments_append_only";

ALTER TABLE "package_prices" DROP CONSTRAINT "package_prices_region_currency_check";
ALTER TABLE "payments" DROP CONSTRAINT "payments_currency_check";
ALTER TABLE "subscription_periods" DROP CONSTRAINT "subscription_periods_currency_check";

DELETE FROM "package_prices" WHERE "region" = 'global';
DELETE FROM "vat_notes" WHERE "region" = 'global';
UPDATE "payments" SET "currency" = 'EGP' WHERE "currency" = 'USD';
UPDATE "subscription_periods" SET "currency" = 'EGP' WHERE "currency" = 'USD';
UPDATE "subscription_lines" SET "currency" = 'EGP' WHERE "currency" = 'USD';

-- Prices: one per version and period.
ALTER TABLE "package_prices" DROP CONSTRAINT "package_prices_pkey";
ALTER TABLE "package_prices" DROP COLUMN "region";
ALTER TABLE "package_prices" ADD CONSTRAINT "package_prices_pkey" PRIMARY KEY ("version_id", "period");

-- The VAT note: one row.
ALTER TABLE "vat_notes" DROP CONSTRAINT "vat_notes_pkey";
ALTER TABLE "vat_notes" ADD COLUMN "id" TEXT;
UPDATE "vat_notes" SET "id" = 'product';
ALTER TABLE "vat_notes" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "vat_notes" ALTER COLUMN "id" SET DEFAULT 'product';
ALTER TABLE "vat_notes" DROP COLUMN "region";
ALTER TABLE "vat_notes" ADD CONSTRAINT "vat_notes_pkey" PRIMARY KEY ("id");

-- Add-on and line prices: an amount each, no longer per region.
UPDATE "add_on_settings" SET
    "prices" = COALESCE((SELECT jsonb_object_agg("key", "value" -> 'egypt') FROM jsonb_each("prices")), '{}'::jsonb),
    "line_prices" = COALESCE((SELECT jsonb_object_agg("key", "value" -> 'egypt') FROM jsonb_each("line_prices")), '{}'::jsonb);

-- The landing's pricing text loses its region switch.
UPDATE "pricing_texts" SET "text" = ("text" - 'regions') || jsonb_build_object('switchLabels', ("text" -> 'switchLabels') - 'region');

ALTER TABLE "subscription_periods" DROP COLUMN "region";
ALTER TABLE "payments" DROP COLUMN "slot";
ALTER TABLE "accounts" DROP COLUMN "billing_country", DROP COLUMN "currency";
ALTER TABLE "pending_signups" DROP COLUMN "billing_country";

-- Currency keeps EGP alone; the region type goes.
ALTER TYPE "currency" RENAME TO "currency_old";
CREATE TYPE "currency" AS ENUM ('EGP');
ALTER TABLE "package_prices" ALTER COLUMN "currency" TYPE "currency" USING "currency"::text::"currency";
ALTER TABLE "subscription_periods" ALTER COLUMN "currency" TYPE "currency" USING "currency"::text::"currency";
ALTER TABLE "payments" ALTER COLUMN "currency" TYPE "currency" USING "currency"::text::"currency";
ALTER TABLE "subscription_lines" ALTER COLUMN "currency" TYPE "currency" USING "currency"::text::"currency";
DROP TYPE "currency_old";
DROP TYPE "price_region";

CREATE OR REPLACE FUNCTION "payments_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'payments are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
    IF NEW."kind" IS DISTINCT FROM OLD."kind" OR NEW."amount" IS DISTINCT FROM OLD."amount" OR NEW."currency" IS DISTINCT FROM OLD."currency"
        OR NEW."provider" IS DISTINCT FROM OLD."provider" OR NEW."refund_of_id" IS DISTINCT FROM OLD."refund_of_id"
        OR NEW."package_version_id" IS DISTINCT FROM OLD."package_version_id" OR NEW."billing_period" IS DISTINCT FROM OLD."billing_period"
        OR NEW."created_at" IS DISTINCT FROM OLD."created_at" OR NEW."simulated" IS DISTINCT FROM OLD."simulated"
        OR (OLD."status" <> 'pending' AND NEW."status" IS DISTINCT FROM OLD."status")
        OR (OLD."account_id" IS NOT NULL AND NEW."account_id" IS DISTINCT FROM OLD."account_id" AND NEW."account_id" IS NOT NULL)
        OR (OLD."receipt_number" IS NOT NULL AND NEW."receipt_number" IS DISTINCT FROM OLD."receipt_number") THEN
        RAISE EXCEPTION 'payments are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$;

ALTER TABLE "payments" ENABLE TRIGGER "payments_append_only";

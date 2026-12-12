-- CreateEnum
CREATE TYPE "package_status" AS ENUM ('draft', 'active', 'archived');

-- CreateEnum
CREATE TYPE "price_region" AS ENUM ('egypt', 'global');

-- CreateEnum
CREATE TYPE "billing_period" AS ENUM ('month_1', 'month_3', 'month_6', 'month_12');

-- CreateTable
CREATE TABLE "packages" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "status" "package_status" NOT NULL DEFAULT 'draft',
    "sort_order" INTEGER NOT NULL,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "replacement_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL,
    "published_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_versions" (
    "id" UUID NOT NULL,
    "package_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "name" JSONB NOT NULL,
    "description" JSONB NOT NULL,
    "limits" JSONB NOT NULL,
    "rollover_enabled" BOOLEAN NOT NULL DEFAULT false,
    "rollover_cap" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "package_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_prices" (
    "version_id" UUID NOT NULL,
    "region" "price_region" NOT NULL,
    "period" "billing_period" NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" "currency" NOT NULL,

    CONSTRAINT "package_prices_pkey" PRIMARY KEY ("version_id","region","period")
);

-- CreateTable
CREATE TABLE "vat_notes" (
    "region" "price_region" NOT NULL,
    "note" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "vat_notes_pkey" PRIMARY KEY ("region")
);

-- CreateIndex
CREATE UNIQUE INDEX "packages_key_key" ON "packages"("key");

-- CreateIndex
CREATE UNIQUE INDEX "package_versions_package_id_version_key" ON "package_versions"("package_id", "version");

-- AddForeignKey
ALTER TABLE "packages" ADD CONSTRAINT "packages_replacement_id_fkey" FOREIGN KEY ("replacement_id") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_versions" ADD CONSTRAINT "package_versions_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_prices" ADD CONSTRAINT "package_prices_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "package_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A price is more than zero and at most 1,000,000.00.
ALTER TABLE "package_prices" ADD CONSTRAINT "package_prices_amount_check" CHECK ("amount" > 0 AND "amount" <= 100000000);
ALTER TABLE "package_versions" ADD CONSTRAINT "package_versions_rollover_cap_check" CHECK (("rollover_enabled" AND "rollover_cap" > 0) OR (NOT "rollover_enabled" AND "rollover_cap" IS NULL));

-- The landing's pricing cards now refer to a package by key; prices, names and descriptions come
-- from the package (billing/packages-and-prices.md). Old cards keep their id as the key, their
-- features, call to action and highlight. The section gains its switch, region, period and saving labels.
-- Arabic copy is a placeholder until native review.
CREATE FUNCTION pg_temp.pricing_v2(content JSONB) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'title', content->'title',
    'subtitle', content->'subtitle',
    'badge', content->'badge',
    'switchLabels', jsonb_build_object(
      'region', jsonb_build_object('en', 'Prices for', 'ar', 'الأسعار في'),
      'period', jsonb_build_object('en', 'Billing period', 'ar', 'مدة الاشتراك')),
    'regions', jsonb_build_object(
      'egypt', jsonb_build_object('en', 'Egypt · EGP', 'ar', 'مصر · جنيه مصري'),
      'global', jsonb_build_object('en', 'Other countries · USD', 'ar', 'دول أخرى · دولار أمريكي')),
    'periods', jsonb_build_object(
      'month_1', jsonb_build_object('label', jsonb_build_object('en', 'Monthly', 'ar', 'شهري'), 'suffix', jsonb_build_object('en', '/ month', 'ar', '/ شهريًا')),
      'month_3', jsonb_build_object('label', jsonb_build_object('en', '3 months', 'ar', '٣ أشهر'), 'suffix', jsonb_build_object('en', '/ 3 months', 'ar', '/ ٣ أشهر')),
      'month_6', jsonb_build_object('label', jsonb_build_object('en', '6 months', 'ar', '٦ أشهر'), 'suffix', jsonb_build_object('en', '/ 6 months', 'ar', '/ ٦ أشهر')),
      'month_12', jsonb_build_object('label', jsonb_build_object('en', 'Yearly', 'ar', 'سنوي'), 'suffix', jsonb_build_object('en', '/ year', 'ar', '/ سنويًا'))),
    'saving', jsonb_build_object('en', 'Save {percent}% · {amount}', 'ar', 'وفّر {percent}٪ · {amount}'),
    'plans', COALESCE((
      SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'packageKey', plan->'id', 'features', plan->'features', 'cta', plan->'cta', 'highlighted', plan->'highlighted')) ORDER BY position)
      FROM jsonb_array_elements(content->'plans') WITH ORDINALITY AS plans(plan, position)), '[]'::jsonb));
$$;

UPDATE "content_entries" SET "draft" = pg_temp.pricing_v2("draft") WHERE "key" = 'pricing' AND "draft" ? 'plans' AND NOT "draft" ? 'periods';
UPDATE "content_versions" SET "content" = pg_temp.pricing_v2("content") WHERE "entry_key" = 'pricing' AND "content" ? 'plans' AND NOT "content" ? 'periods';

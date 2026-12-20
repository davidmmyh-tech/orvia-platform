-- Whether a package includes the marketing team (plans/12-package-kinds.md). Every package and paid period so far did.
ALTER TABLE "package_versions" ADD COLUMN "includes_marketing" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "subscription_periods" ADD COLUMN "includes_marketing" BOOLEAN NOT NULL DEFAULT true;

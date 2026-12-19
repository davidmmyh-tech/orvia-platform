-- Visitors' reports about a store, and addresses staff took back (docs/features/sites/abuse-controls.md).
CREATE TYPE "store_report_reason" AS ENUM ('scam', 'illegal_products', 'counterfeit', 'offensive', 'other');

CREATE TABLE "store_reports" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "reason" "store_report_reason" NOT NULL,
    "note" TEXT NOT NULL,
    "contact_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),
    "closed_by_id" UUID,
    CONSTRAINT "store_reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "store_reports_closed_at_created_at_idx" ON "store_reports"("closed_at", "created_at");
CREATE INDEX "store_reports_store_id_idx" ON "store_reports"("store_id");
ALTER TABLE "store_reports" ADD CONSTRAINT "store_reports_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_reports" ADD CONSTRAINT "store_reports_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "blocked_slugs" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "blocked_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "blocked_slugs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "blocked_slugs_slug_key" ON "blocked_slugs"("slug");

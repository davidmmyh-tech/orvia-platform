-- A store at the merchant's own domain (docs/features/sites/own-domains.md).

-- Whether a package lets a store open at its own domain. No package so far did.
ALTER TABLE "package_versions" ADD COLUMN "includes_own_domain" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "subscription_periods" ADD COLUMN "includes_own_domain" BOOLEAN NOT NULL DEFAULT false;

-- The pricing section's words gain a line for it.
UPDATE "pricing_texts" SET "text" = jsonb_set("text"::jsonb, '{includes,ownDomain}', '{"en":"Your store at your own domain","ar":"متجرك على نطاقك الخاص"}'::jsonb)
WHERE "text"::jsonb ? 'includes' AND NOT ("text"::jsonb -> 'includes') ? 'ownDomain';

CREATE TYPE "StoreDomainStatus" AS ENUM ('unproved', 'connecting', 'live', 'stopped');
CREATE TYPE "StoreDomainProblem" AS ENUM ('proof_missing', 'taken', 'not_pointing', 'securing', 'refused');

CREATE TABLE "store_domains" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "hostname" TEXT NOT NULL,
    "proof_token" TEXT NOT NULL,
    "status" "StoreDomainStatus" NOT NULL DEFAULT 'unproved',
    "problem" "StoreDomainProblem",
    "proved_at" TIMESTAMP(3),
    "waiting_since" TIMESTAMP(3) NOT NULL,
    "live_at" TIMESTAMP(3),
    "checked_at" TIMESTAMP(3),
    "next_check_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_domains_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "store_domains_store_id_key" ON "store_domains"("store_id");
CREATE INDEX "store_domains_hostname_idx" ON "store_domains"("hostname");
CREATE INDEX "store_domains_next_check_at_idx" ON "store_domains"("next_check_at");
ALTER TABLE "store_domains" ADD CONSTRAINT "store_domains_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A proved hostname belongs to one store. One nobody proved keeps nobody out.
CREATE UNIQUE INDEX "store_domains_one_proved" ON "store_domains"("hostname") WHERE "proved_at" IS NOT NULL;

CREATE TABLE "store_domain_removals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hostname" TEXT NOT NULL,
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,

    CONSTRAINT "store_domain_removals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "store_domain_removals_queued_at_idx" ON "store_domain_removals"("queued_at");

-- A proved hostname that is deleted is queued for removal by the database itself, so no way of
-- deleting a row (released, replaced, its workspace or its account gone) can leave one behind.
CREATE FUNCTION "queue_store_domain_removal"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "store_domain_removals" ("hostname") VALUES (OLD."hostname");
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "store_domains_queue_removal"
AFTER DELETE ON "store_domains"
FOR EACH ROW WHEN (OLD."proved_at" IS NOT NULL) EXECUTE FUNCTION "queue_store_domain_removal"();

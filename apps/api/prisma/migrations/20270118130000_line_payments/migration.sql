-- A charge pays for a subscription period, an add-on, or a renewing line bought inside a period
-- (docs/features/billing/renewing-lines.md): a line charge names its subscription and its purchase
-- key, and what it bought is in payment_lines. Replaces the check; no row changes.
ALTER TABLE "payments" DROP CONSTRAINT "payments_kind_check";
ALTER TABLE "payments" ADD CONSTRAINT "payments_kind_check" CHECK (
    ("kind" = 'charge' AND "refund_of_id" IS NULL AND "purpose" IN ('subscription_start', 'renewal') AND "package_version_id" IS NOT NULL AND "billing_period" IS NOT NULL AND "add_on_feature" IS NULL)
    OR ("kind" = 'charge' AND "refund_of_id" IS NULL AND "purpose" = 'add_on' AND "add_on_feature" IS NOT NULL AND "add_on_quantity" > 0 AND "purchase_key" IS NOT NULL AND "subscription_id" IS NULL AND "package_version_id" IS NULL)
    OR ("kind" = 'charge' AND "refund_of_id" IS NULL AND "purpose" = 'line' AND "subscription_id" IS NOT NULL AND "purchase_key" IS NOT NULL AND "package_version_id" IS NULL AND "billing_period" IS NULL AND "add_on_feature" IS NULL)
    OR ("kind" = 'refund' AND "refund_of_id" IS NOT NULL AND "purpose" IS NULL));

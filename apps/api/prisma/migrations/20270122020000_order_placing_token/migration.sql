-- The secret of an order's link, kept with its placing key for the key's one day (docs/features/commerce/checkout.md). The table is new and empty.
ALTER TABLE "order_placings" ADD COLUMN "token" TEXT NOT NULL;

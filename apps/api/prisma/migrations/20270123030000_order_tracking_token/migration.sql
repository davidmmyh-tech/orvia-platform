-- The order link's secret, kept so every email to the shopper can carry the link.
ALTER TABLE "orders" ADD COLUMN "tracking_token" TEXT;

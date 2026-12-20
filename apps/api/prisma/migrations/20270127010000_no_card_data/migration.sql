-- No card data in our database (plan 13, decided 2026-12-20): no saved card, and no card's brand,
-- last four or country on a payment. Only the provider's ids are kept.
DROP TABLE "saved_cards";

ALTER TABLE "payments" DROP COLUMN "card_brand",
DROP COLUMN "card_last4",
DROP COLUMN "card_country";

-- The owner pays each period (plan 13): no retries of ours, two reminders before a period ends,
-- and a pending payment's checkout page kept so paying again opens the same one.
ALTER TABLE "subscriptions" DROP COLUMN "retries",
DROP COLUMN "next_retry_at",
DROP COLUMN "notice_sent_for",
ADD COLUMN "reminders_sent" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "payments" ADD COLUMN "checkout_url" TEXT;

ALTER TYPE "subscription_end_reason" ADD VALUE 'renewal_unpaid';

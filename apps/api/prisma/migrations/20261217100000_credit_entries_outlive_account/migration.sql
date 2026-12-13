-- The credit ledger stays after its account is purged, with the account link cleared (plan 09, decided 2026-12-13).
ALTER TABLE "credit_entries" DROP CONSTRAINT "credit_entries_account_id_fkey";
ALTER TABLE "credit_entries" ALTER COLUMN "account_id" DROP NOT NULL;
ALTER TABLE "credit_entries" ADD CONSTRAINT "credit_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

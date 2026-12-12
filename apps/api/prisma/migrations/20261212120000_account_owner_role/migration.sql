-- Its own migration: Postgres cannot use a new enum value in the transaction that adds it.
ALTER TYPE "account_role" ADD VALUE 'owner' BEFORE 'admin';

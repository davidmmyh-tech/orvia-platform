import { rmSync } from "node:fs";
import { resetE2eStores, runSql } from "@orvia/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL, OUTBOX_DIR } from "./env";

/**
 * Every run starts from an empty install with sign-up open: the e2e database is migrated and
 * emptied, its Redis db flushed, the outbox emptied, and the `customer_signup` and `customer_invites`
 * flags turned on (they are off on a new install).
 * Needs local services up (`pnpm services:up`) and the API built (`pnpm --filter @orvia/api build`).
 */
export default async function globalSetup(): Promise<void> {
  const stores = { databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR };
  await resetE2eStores(stores);
  runSql(stores, `INSERT INTO feature_flags (key, enabled, updated_at) VALUES ('customer_signup', true, now()), ('customer_invites', true, now());`);
  rmSync(OUTBOX_DIR, { recursive: true, force: true });
}

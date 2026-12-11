import { execFileSync } from "node:child_process";
import { resetE2eStores } from "@orvia/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";

/** Stores the repo's landing content as version 1 of every CMS entry, as on a new server (content:seed). */
function seedContent(): void {
  execFileSync("node", ["dist/scripts/content-seed.js"], {
    cwd: API_DIR,
    env: { ...process.env, APP_ENV: "local", DATABASE_URL: E2E_DATABASE_URL, REDIS_URL: E2E_REDIS_URL, LOG_LEVEL: "warn" },
    stdio: "pipe",
  });
}

/**
 * Every run starts from a fresh install: the e2e database is migrated and emptied, its Redis db
 * flushed, and the CMS content seeded. The first test then runs first-time setup to create the admin.
 * Needs local services up (`pnpm services:up`) and the API built (`pnpm --filter @orvia/api build`).
 */
export default async function globalSetup(): Promise<void> {
  await resetE2eStores({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR });
  seedContent();
}

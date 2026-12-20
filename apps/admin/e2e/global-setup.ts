import { execFileSync } from "node:child_process";
import { resetE2eStores } from "@orvistra/testing/e2e";
import { API_DIR, E2E_DATABASE_URL, E2E_REDIS_URL } from "./env";

/** The same simulators the e2e API runs on (playwright.config.ts): a CI runner has no apps/api/.env to supply them. */
const SIMULATED_PROVIDERS = {
  SIMULATIONS_ENABLED: "true",
  EMAIL_PROVIDER_SIMULATION_ENABLED: "true",
  PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
  AI_PROVIDER_SIMULATION_ENABLED: "true",
  EMAIL_PROVIDER: "simulated",
  AI_TEXT_PROVIDER: "simulated",
  AI_ACCOUNT_PROVIDER: "simulated",
  AI_MEDIA_PROVIDER: "simulated",
  SOCIAL_PROVIDER: "simulated",
  SOCIAL_PROVIDER_SIMULATION_ENABLED: "true",
  SOCIAL_PROVIDER_API_KEY: "",
  STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
  STORE_PAYMENTS_PROVIDERS: "simulated",
  STORE_SECRETS_KEY: "dGVzdC1zdG9yZS1zZWNyZXRzLWtleS1ub3QtcmVhbCE=",
  STORAGE_PROVIDER: "local",
  STORAGE_PROVIDER_SIMULATION_ENABLED: "false",
  STORAGE_LOCAL_DIR: ".storage-e2e-admin",
  AI_PROVIDER_API_KEY: "",
  EMAIL_PROVIDER_API_KEY: "",
};

/** Stores the repo's landing content as version 1 of every CMS entry, as on a new server (content:seed). */
function seedContent(): void {
  // From the suite's own build (playwright.config.ts starts its API first): dist/ exists only
  // where `pnpm dev` has run, never on CI.
  execFileSync("node", ["dist-e2e-admin/scripts/content-seed.js"], {
    cwd: API_DIR,
    env: { ...process.env, APP_ENV: "local", DATABASE_URL: E2E_DATABASE_URL, REDIS_URL: E2E_REDIS_URL, CACHE_REDIS_URL: E2E_REDIS_URL, TELEMETRY_OTLP_ENDPOINT: "", LOG_LEVEL: "warn", ...SIMULATED_PROVIDERS },
    stdio: "pipe",
  });
}

/**
 * Every run starts from a fresh install: the e2e database is migrated and emptied, its Redis db
 * flushed, and the CMS content seeded. The first test then runs first-time setup to create the admin.
 * Needs local services up (`pnpm services:up`); playwright.config.ts builds the API and the admin.
 */
export default async function globalSetup(): Promise<void> {
  await resetE2eStores({ databaseUrl: E2E_DATABASE_URL, redisUrl: E2E_REDIS_URL, apiDir: API_DIR });
  seedContent();
}

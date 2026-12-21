import { defineConfig, devices } from "@playwright/test";
import { ADMIN_PORT, API_DIR, API_OUT, API_PORT, E2E_DATABASE_URL, E2E_REDIS_URL } from "./e2e/env";

/** Building comes first in a server's start, so it needs longer than Playwright's 60s default. */
const BUILD_TIMEOUT = 180_000;

/**
 * E2E runs on its own API (:4100), admin (:5175), database (orvia_e2e) and Redis db (2), so it never
 * touches your dev servers or data. Each run starts from an empty install (e2e/global-setup.ts).
 * It runs what ships: the API compiled into its own folder (apps/api/dist-e2e-admin, never the
 * dist/ your `pnpm dev` runs from) and the admin's production build, both rebuilt each run so
 * they always match the source. Before: `pnpm services:up`.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  retries: process.env.CI ? 2 : 0,
  // Seven short tests: two browsers finish them in about the same time and leave the CPU to the
  // dashboard suite running beside this one.
  workers: 2,
  use: {
    baseURL: `http://localhost:${ADMIN_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    // First-time setup creates the admin; everything else runs after it.
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"] },
  ],
  webServer: [
    {
      command: `node scripts/build-e2e.mjs ${API_OUT} && node ${API_OUT}/main.js`,
      cwd: API_DIR,
      url: `http://localhost:${API_PORT}/health`,
      timeout: BUILD_TIMEOUT,
      // Never reuse a server: one already on this port could point at other data.
      reuseExistingServer: false,
      // Only warnings and errors (LOG_LEVEL below), shown with the test output: a 500 explains itself.
      stdout: "pipe",
      env: {
        APP_ENV: "local",
        PORT: String(API_PORT),
        DATABASE_URL: E2E_DATABASE_URL,
        REDIS_URL: E2E_REDIS_URL,
        // The cache shares the run's Redis db, so the reset empties rate limits too; and no traces are sent.
        CACHE_REDIS_URL: E2E_REDIS_URL,
        TELEMETRY_OTLP_ENDPOINT: "",
        CORS_ORIGINS: `http://localhost:${ADMIN_PORT}`,
        SWAGGER_ENABLED: "false",
        LOG_LEVEL: "warn",
        // The simulators (email, payments) need this switch; without it the API needs real providers.
        SIGNUP_DEV_COUNTRY: "EG",

        SIMULATIONS_ENABLED: "true",
        EMAIL_PROVIDER_SIMULATION_ENABLED: "true",
        PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
        AI_PROVIDER_SIMULATION_ENABLED: "true",
        // Pinned, and the keys emptied, so a real key in a local .env is never used here.
        EMAIL_PROVIDER: "simulated",
        AI_TEXT_PROVIDER: "simulated",
        AI_ACCOUNT_PROVIDER: "simulated",
        AI_MEDIA_PROVIDER: "simulated",
        SOCIAL_PROVIDER: "simulated",
        SOCIAL_PROVIDER_SIMULATION_ENABLED: "true",
        SOCIAL_PROVIDER_API_KEY: "",
        STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
        STORE_PAYMENTS_PROVIDERS: "simulated",
        STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: "true",
        STORE_DOMAINS_PROVIDER: "simulated",
        STORE_DOMAINS_PROVIDER_API_KEY: "",
        STORE_SECRETS_KEY: "dGVzdC1zdG9yZS1zZWNyZXRzLWtleS1ub3QtcmVhbCE=",
        STORAGE_PROVIDER: "local",
        STORAGE_PROVIDER_SIMULATION_ENABLED: "false",
        STORAGE_LOCAL_DIR: ".storage-e2e-admin",
        AI_PROVIDER_API_KEY: "",
        EMAIL_PROVIDER_API_KEY: "",
        // Pinned as well: a local .env may name the real payments provider, and a test must never open its checkout.
        PAYMENTS_PROVIDER: "simulated",
        PAYMENTS_PROVIDER_API_KEY: "",
        PAYMENTS_PROVIDER_WEBHOOK_SECRET: "",
        SOCIAL_PROVIDER_WEBHOOK_SECRET: "",
      },
    },
    {
      // The production build, served as built; its own folder, so it never touches a release build.
      command: `pnpm exec vite build --outDir dist-e2e --emptyOutDir --logLevel warn && pnpm exec vite preview --outDir dist-e2e --port ${ADMIN_PORT} --strictPort`,
      url: `http://localhost:${ADMIN_PORT}`,
      timeout: BUILD_TIMEOUT,
      reuseExistingServer: false,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});

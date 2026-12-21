import { defineConfig, devices } from "@playwright/test";
import { API_DIR, API_PORT, DASHBOARD_PORT, DASHBOARD_URL, E2E_DATABASE_URL, E2E_REDIS_URL, OUTBOX_DIR } from "./e2e/env";

const API_OUT = "dist-e2e-dashboard";
/** Building comes first in a server's start, so it needs longer than Playwright's 60s default. */
const BUILD_TIMEOUT = 180_000;

/**
 * E2E runs on its own API (:4110), worker, dashboard (:5176), database (orvia_dashboard_e2e) and
 * Redis db (3), so it never touches your dev servers or data, or the admin's e2e run. Each run
 * starts from an empty install (e2e/global-setup.ts). Emails go to test-results/outbox.
 * It runs what ships: the API compiled into its own folder (apps/api/dist-e2e-dashboard, never the
 * dist/ your `pnpm dev` runs from) and the dashboard's production build, both rebuilt each run so
 * they always match the source. Before: `pnpm services:up`.
 */
const apiEnv = {
  APP_ENV: "local",
  DATABASE_URL: E2E_DATABASE_URL,
  REDIS_URL: E2E_REDIS_URL,
  // The cache shares the run's Redis db, so the reset empties rate limits too; and no traces are sent.
  CACHE_REDIS_URL: E2E_REDIS_URL,
  TELEMETRY_OTLP_ENDPOINT: "",
  DASHBOARD_URL,
  CORS_ORIGINS: DASHBOARD_URL,
  // So a store's address shows with its domain (sites/store.md). Not a real domain.
  STORES_DOMAIN: "stores.test",
  // Where a preview link points. Not a real host: the tests read the link and never open it.
  STORES_PREVIEW_URL: "https://preview.stores.test",
  // E2E runs on the simulators (email, payments), which need this switch.
  SIGNUP_DEV_COUNTRY: "EG",

  SIMULATIONS_ENABLED: "true",
  EMAIL_PROVIDER_SIMULATION_ENABLED: "true",
  PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
  AI_PROVIDER_SIMULATION_ENABLED: "true",
  EMAIL_PROVIDER: "simulated",
  // Chat replies come from the simulator, a word at a time (ai-and-chat.md).
  AI_TEXT_PROVIDER: "simulated",
  AI_ACCOUNT_PROVIDER: "simulated",
  AI_MEDIA_PROVIDER: "simulated",
  // Files go to a folder of this suite's own: the API and the worker are two programs (files-and-storage.md).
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
  STORAGE_LOCAL_DIR: ".storage-e2e-dashboard",
  // Emptied, so a real key in a local .env is never used here.
  AI_PROVIDER_API_KEY: "",
  EMAIL_PROVIDER_API_KEY: "",
  // Pinned as well: a local .env may name the real payments provider, and a test must never open its checkout.
  PAYMENTS_PROVIDER: "simulated",
  PAYMENTS_PROVIDER_API_KEY: "",
  PAYMENTS_PROVIDER_WEBHOOK_SECRET: "",
  SOCIAL_PROVIDER_WEBHOOK_SECRET: "",
  AI_SIMULATOR_DELAY_MS: "20",
  EMAIL_OUTBOX_DIR: OUTBOX_DIR,
  SWAGGER_ENABLED: "false",
  // Per-IP limits read X-Forwarded-For, which each test sets (e2e/test.ts).
  TRUST_PROXY: "1",
};

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  retries: process.env.CI ? 2 : 0,
  // Fixed, not half the cores: with the admin suite (2) beside it, five browsers leave room for the
  // servers, the database and your dev stack; eight browsers on eight cores stalled single steps.
  workers: 3,
  // Journeys with two people (sign up, invite, join, sign in again) take about 25s when the
  // workers run together with the API, worker and dashboard on one machine; 30s was too tight.
  timeout: 60_000,
  // The same load slows single steps past the 5s default: subscribing is about ten database steps,
  // each near a second while both apps' suites run beside your dev servers.
  expect: { timeout: 10_000 },
  use: {
    baseURL: DASHBOARD_URL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Servers start in order, each once ready: the worker below reuses this build.
      command: `node scripts/build-e2e.mjs ${API_OUT} && node ${API_OUT}/main.js`,
      cwd: API_DIR,
      url: `http://localhost:${API_PORT}/health`,
      timeout: BUILD_TIMEOUT,
      // Never reuse a server: one already on this port could point at other data.
      reuseExistingServer: false,
      // Only warnings and errors, shown with the test output: a 500 explains itself.
      stdout: "pipe",
      env: { ...apiEnv, PORT: String(API_PORT), LOG_LEVEL: "warn" },
    },
    {
      // Sends the emails the API queues. It has no port; it is ready when it logs that it started.
      command: `node ${API_OUT}/worker.js`,
      cwd: API_DIR,
      wait: { stdout: /Worker started/ },
      reuseExistingServer: false,
      env: { ...apiEnv, LOG_LEVEL: "info" },
    },
    {
      // The production build, served as built; its own folder, so it never touches a release build.
      command: `pnpm exec vite build --outDir dist-e2e --emptyOutDir --logLevel warn && pnpm exec vite preview --outDir dist-e2e --port ${DASHBOARD_PORT} --strictPort`,
      url: DASHBOARD_URL,
      timeout: BUILD_TIMEOUT,
      reuseExistingServer: false,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});

import { defineConfig, devices } from "@playwright/test";
import { API_DIR, API_PORT, API_URL, E2E_DATABASE_URL, E2E_REDIS_URL, EDITOR_ORIGIN, INTERNAL_KEY, SITES_PORT, STORE_SECRETS_KEY, STORES_DOMAIN } from "./e2e/env";

const API_OUT = "dist-e2e-sites";
const SITES_OUT = ".next-e2e";
/** Building comes first in a server's start, so it needs longer than Playwright's 60s default. */
const BUILD_TIMEOUT = 240_000;

/**
 * E2E runs on its own API (:4120), sites server (:3101), database (orvia_sites_e2e) and Redis db
 * (15), so it never touches your dev servers or data, or another app's e2e run. It runs
 * production builds: the API compiled into its own folder (apps/api/dist-e2e-sites, never the
 * dist/ your `pnpm dev` runs from) and this app built into `.next-e2e`, both rebuilt each run.
 * Before: `pnpm services:up`.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  retries: process.env.CI ? 2 : 0,
  // Fixed, like the other suites: room for the servers, the database and your dev stack.
  workers: 2,
  use: { trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // The stand-in for the dashboard (`EDITOR_ORIGIN`) is a made-up public name framing a preview on this machine,
        // which the browser's local-network check refuses. Real ones are both local (dev) or both public.
        launchOptions: { args: ["--disable-features=LocalNetworkAccessChecks"] },
      },
    },
  ],
  webServer: [
    {
      command: `node scripts/build-e2e.mjs ${API_OUT} && node ${API_OUT}/main.js`,
      cwd: API_DIR,
      url: `${API_URL}/health`,
      timeout: BUILD_TIMEOUT,
      // Never reuse a server: one already on this port could point at other data.
      reuseExistingServer: false,
      stdout: "pipe",
      env: {
        APP_ENV: "local",
        PORT: String(API_PORT),
        LOG_LEVEL: "warn",
        DATABASE_URL: E2E_DATABASE_URL,
        REDIS_URL: E2E_REDIS_URL,
        // The cache shares the run's Redis db: the hosts this app remembers live there, and the reset empties them.
        CACHE_REDIS_URL: E2E_REDIS_URL,
        TELEMETRY_OTLP_ENDPOINT: "",
        STOREFRONT_INTERNAL_KEY: INTERNAL_KEY,
        STOREFRONT_INTERNAL_KEY_PREVIOUS: "",
        // Nothing here reaches a provider; every one is still pinned to its simulator, with no key.
        // A store's own address is made from these: the gateway sends the shopper back to it.
        STORES_DOMAIN,
        STORES_PREVIEW_URL: `http://preview.${STORES_DOMAIN}:${String(SITES_PORT)}`,
        SIGNUP_DEV_COUNTRY: "EG",
        SIMULATIONS_ENABLED: "true",
        EMAIL_PROVIDER_SIMULATION_ENABLED: "true",
        PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
        AI_PROVIDER_SIMULATION_ENABLED: "true",
        SOCIAL_PROVIDER_SIMULATION_ENABLED: "true",
        STORAGE_PROVIDER_SIMULATION_ENABLED: "true",
        EMAIL_PROVIDER: "simulated",
        AI_TEXT_PROVIDER: "simulated",
        AI_ACCOUNT_PROVIDER: "simulated",
        AI_MEDIA_PROVIDER: "simulated",
        SOCIAL_PROVIDER: "simulated",
        STORAGE_PROVIDER: "simulated",
        STORAGE_LOCAL_DIR: "",
        PAYMENTS_PROVIDER: "simulated",
        AI_PROVIDER_API_KEY: "",
        EMAIL_PROVIDER_API_KEY: "",
        SOCIAL_PROVIDER_API_KEY: "",
        STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
        STORE_PAYMENTS_PROVIDERS: "simulated",
        STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: "true",
        STORE_DOMAINS_PROVIDER: "simulated",
        STORE_DOMAINS_PROVIDER_API_KEY: "",
        STORE_SECRETS_KEY,
        SWAGGER_ENABLED: "false",
        TRUST_PROXY: "0",
      },
    },
    {
      // The production build, in a folder of its own, served as built.
      command: `pnpm exec next build && pnpm exec next start -p ${String(SITES_PORT)}`,
      // Its plain address is no store's host and answers 404, so it is ready when it says so.
      wait: { stdout: /Ready in/ },
      timeout: BUILD_TIMEOUT,
      reuseExistingServer: false,
      stdout: "pipe",
      env: {
        SITES_DIST_DIR: SITES_OUT,
        STORES_DOMAIN,
        API_INTERNAL_URL: API_URL,
        STOREFRONT_INTERNAL_KEY: INTERNAL_KEY,
        CACHE_REDIS_URL: E2E_REDIS_URL,
        // Each test names its own shopper in X-Forwarded-For; with no proxy in front, the last entry is read.
        TRUST_PROXY: "0",
        EDITOR_ORIGINS: EDITOR_ORIGIN,
        // As where real stores are served: the run checks what a search engine is told.
        STORES_INDEXABLE: "true",
      },
    },
  ],
});

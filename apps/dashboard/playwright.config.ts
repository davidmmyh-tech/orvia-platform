import { defineConfig, devices } from "@playwright/test";
import { API_PORT, DASHBOARD_PORT, DASHBOARD_URL, E2E_DATABASE_URL, E2E_REDIS_URL, OUTBOX_DIR } from "./e2e/env";

/**
 * E2E runs on its own API (:4110), worker, dashboard (:5176), database (orvia_dashboard_e2e) and
 * Redis db (3), so it never touches your dev servers or data, or the admin's e2e run. Each run
 * starts from an empty install (e2e/global-setup.ts). Emails go to test-results/outbox.
 * Before: `pnpm services:up` and `pnpm --filter @orvia/api build`.
 */
const apiEnv = {
  APP_ENV: "local",
  DATABASE_URL: E2E_DATABASE_URL,
  REDIS_URL: E2E_REDIS_URL,
  DASHBOARD_URL,
  CORS_ORIGINS: DASHBOARD_URL,
  // E2E runs on the simulators (email, payments), which need this switch.
  SIMULATIONS_ENABLED: "true",
  EMAIL_PROVIDER: "simulated",
  EMAIL_OUTBOX_DIR: OUTBOX_DIR,
  SWAGGER_ENABLED: "false",
  // Per-IP limits read X-Forwarded-For, which each test sets (e2e/test.ts).
  TRUST_PROXY: "1",
};

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  retries: process.env.CI ? 2 : 0,
  // Journeys with two people (sign up, invite, join, sign in again) take about 25s when the
  // workers run together with the API, worker and dashboard on one machine; 30s was too tight.
  timeout: 60_000,
  use: {
    baseURL: DASHBOARD_URL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm --filter @orvia/api start",
      url: `http://localhost:${API_PORT}/health`,
      // Never reuse a server: one already on this port could point at other data.
      reuseExistingServer: false,
      env: { ...apiEnv, PORT: String(API_PORT), LOG_LEVEL: "warn" },
    },
    {
      // Sends the emails the API queues. It has no port; it is ready when it logs that it started.
      command: "pnpm --filter @orvia/api start:worker",
      wait: { stdout: /Worker started/ },
      reuseExistingServer: false,
      env: { ...apiEnv, LOG_LEVEL: "info" },
    },
    {
      // --bypass-lock: runs beside your own `pnpm dev` (another port, another API).
      command: `pnpm exec vite --port ${DASHBOARD_PORT} --strictPort --bypass-lock`,
      url: DASHBOARD_URL,
      reuseExistingServer: false,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});

import { defineConfig, devices } from "@playwright/test";
import { ADMIN_PORT, API_PORT, E2E_DATABASE_URL, E2E_REDIS_URL } from "./e2e/env";

/**
 * E2E runs on its own API (:4100), admin (:5175), database (orvia_e2e) and Redis db (2), so it never
 * touches your dev servers or data. Each run starts from an empty install (e2e/global-setup.ts).
 * Before: `pnpm services:up` and `pnpm --filter @orvia/api build`.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  retries: process.env.CI ? 2 : 0,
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
      command: "pnpm --filter @orvia/api start",
      url: `http://localhost:${API_PORT}/health`,
      // Never reuse a server: one already on this port could point at other data.
      reuseExistingServer: false,
      env: {
        APP_ENV: "local",
        PORT: String(API_PORT),
        DATABASE_URL: E2E_DATABASE_URL,
        REDIS_URL: E2E_REDIS_URL,
        CORS_ORIGINS: `http://localhost:${ADMIN_PORT}`,
        SWAGGER_ENABLED: "false",
        LOG_LEVEL: "warn",
        // The simulators (email, payments) need this switch; without it the API needs real providers.
        SIMULATIONS_ENABLED: "true",
      },
    },
    {
      // --bypass-lock: runs beside your own `pnpm dev` (another port, another API).
      command: `pnpm exec vite --port ${ADMIN_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${ADMIN_PORT}`,
      reuseExistingServer: false,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The dashboard e2e run's own world, apart from your dev servers and data and from the admin's
 * e2e run (orvia_e2e, Redis db 2, :4100, :5175): its own database, Redis db, API and dashboard
 * ports. Override with DASHBOARD_E2E_DATABASE_URL / DASHBOARD_E2E_REDIS_URL.
 */
export const API_PORT = 4110;
export const DASHBOARD_PORT = 5176;
export const DASHBOARD_URL = `http://localhost:${DASHBOARD_PORT}`;
export const E2E_DATABASE_URL = process.env.DASHBOARD_E2E_DATABASE_URL ?? "postgresql://orvia:orvia@localhost:5432/orvia_dashboard_e2e";
export const E2E_REDIS_URL = process.env.DASHBOARD_E2E_REDIS_URL ?? "redis://localhost:6379/3";

const here = dirname(fileURLToPath(import.meta.url));
export const API_DIR = resolve(here, "../../api");

/** Where the e2e worker's simulated email provider writes each email it "sends". */
export const OUTBOX_DIR = resolve(here, "../test-results/outbox");

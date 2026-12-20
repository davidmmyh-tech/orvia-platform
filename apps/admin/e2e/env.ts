import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The e2e run's own world, apart from your dev servers and data: its own database,
 * Redis db, API port and admin port. Override with E2E_DATABASE_URL / E2E_REDIS_URL.
 */
export const API_PORT = 4100;
export const ADMIN_PORT = 5175;
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://orvia:orvia@localhost:5432/orvia_e2e";
export const E2E_REDIS_URL = process.env.E2E_REDIS_URL ?? "redis://localhost:6379/2";

const here = dirname(fileURLToPath(import.meta.url));
export const API_DIR = resolve(here, "../../api");
/** The API compiled for this suite alone (in API_DIR), never the dist/ `pnpm dev` runs from, which CI never builds. */
export const API_OUT = "dist-e2e-admin";

/** The admin created by first-time setup at the start of each run; the other tests sign in with it. */
export const ADMIN_FILE = resolve(here, "../test-results/e2e-admin.json");
/**
 * The first admin's signed-in session, saved by first-time setup. A test that only needs to be
 * signed in starts from it (`test.use({ storageState: ADMIN_STATE_FILE })`) in place of signing in:
 * sign-in is limited to 10 tries in 15 minutes, and the whole run shares that limit.
 */
export const ADMIN_STATE_FILE = resolve(here, "../test-results/e2e-admin-state.json");
export const OWNER = { displayName: "Test Owner", username: "test-owner", password: "test-owner-password-1" };

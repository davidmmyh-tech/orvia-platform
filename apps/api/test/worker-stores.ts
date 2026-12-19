/**
 * Each Jest worker has its own database and Redis db, so integration files run side by side
 * (testing skill, rule 10). Worker 1 uses the base ones; test/integration/global-setup.ts makes
 * and migrates the others.
 */
export const BASE_DATABASE_URL = "postgresql://orvia:orvia@localhost:5432/orvia_test";
export const BASE_REDIS_URL = "redis://localhost:6379/1";
/** Redis dbs 2 and 3 belong to the admin and dashboard e2e suites, and 15 to the sites one; workers 2 and up take 4 onwards. */
const FIRST_WORKER_REDIS_DB = 4;

export function workerDatabaseUrl(base: string, worker: number): string {
  if (worker <= 1) return base;
  const url = new URL(base);
  url.pathname = `${url.pathname}_${String(worker)}`;
  return url.toString();
}

export function workerRedisUrl(base: string, worker: number): string {
  if (worker <= 1) return base;
  const url = new URL(base);
  url.pathname = `/${String(FIRST_WORKER_REDIS_DB + worker - 2)}`;
  return url.toString();
}

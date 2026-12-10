/**
 * Shared test helpers (SETUP.md step 6b, testing skill): factories, fakes for
 * third-party adapters, and test-app builders. Each feature adds its own here.
 * The staging seed (`db:seed`) builds its fake data from these factories too.
 */

let sequence = 0;

/** A unique, readable id for test data, such as `team-3`. */
export function uniqueId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

/** A backing service the API cannot work without. */
export type Dependency = "database" | "redis";

/** Network failures: the service is down or unreachable, not a bug in the query. */
const NETWORK_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN", "EPIPE"]);

/**
 * Prisma codes for "cannot reach or lost the database": can't reach (P1001), timed out (P1002, P1008),
 * server closed the connection (P1017), connection pool timed out (P2024).
 */
const PRISMA_CONNECTION_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

/** What the pg pool throws, as a plain Error, when no connection came free in time. Checked against pg 8. */
const POOL_WAIT_TIMEOUT = "timeout exceeded when trying to connect";

type MaybeError = { name?: unknown; code?: unknown; message?: unknown; cause?: unknown };

const isPrismaError = (name: unknown) => typeof name === "string" && name.startsWith("PrismaClient");

/**
 * Which dependency is down, if this error means one is; otherwise null.
 * Matches by name and code rather than class, so it needs no import from either client.
 * Shapes checked against ioredis 6 and Prisma 7 with the pg adapter.
 */
export function unavailableDependency(exception: unknown): Dependency | null {
  if (typeof exception !== "object" || exception === null) return null;
  const { name, code, message, cause } = exception as MaybeError;

  if (isPrismaError(name)) {
    if (name === "PrismaClientInitializationError") return "database";
    if (typeof code === "string" && (PRISMA_CONNECTION_CODES.has(code) || NETWORK_CODES.has(code))) return "database";
    return null;
  }

  // The pg pool: every connection stayed busy for the whole wait (CONNECTION_WAIT_MS in prisma.service.ts).
  if (message === POOL_WAIT_TIMEOUT) return "database";

  // ioredis: gave up retrying while disconnected, or the connection was already closed.
  if (name === "MaxRetriesPerRequestError") return "redis";
  if (message === "Connection is closed.") return "redis";

  // A wrapped error (for example a driver error inside another): look one level down.
  return cause && cause !== exception ? unavailableDependency(cause) : null;
}

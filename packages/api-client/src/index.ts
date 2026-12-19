import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

/**
 * Typed client for the Orvistra API, used by the dashboard and admin.
 * Types come from apps/api/openapi.json: run `pnpm api:generate` after an API change.
 */

export type { components, paths };
export type ErrorResponse = components["schemas"]["ErrorResponse"];

const CSRF_COOKIE = "orvistra_csrf";
const CSRF_HEADER = "x-csrf-token";
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

/**
 * Sends the CSRF token on every write (SETUP.md step 0.8). If the cookie is not
 * set yet, it asks the API for one first.
 */
function csrfMiddleware(baseUrl: string): Middleware {
  return {
    async onRequest({ request }) {
      if (!UNSAFE_METHODS.has(request.method)) return undefined;
      let token = readCookie(CSRF_COOKIE);
      if (!token) {
        await fetch(`${baseUrl}/v1/csrf`, { credentials: "include" });
        token = readCookie(CSRF_COOKIE);
      }
      if (token) request.headers.set(CSRF_HEADER, token);
      return request;
    },
  };
}

export function createApiClient({ baseUrl }: { baseUrl: string }) {
  const client = createClient<paths>({
    baseUrl,
    credentials: "include",
    // Look fetch up on each call, so test stubs and mock servers installed later still apply.
    fetch: (request) => globalThis.fetch(request),
  });
  client.use(csrfMiddleware(baseUrl));
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** True when a value is the API's ErrorResponse, so the app can show text for its errorCode. */
export function isErrorResponse(value: unknown): value is ErrorResponse {
  return typeof value === "object" && value !== null && "errorCode" in value && "requestId" in value;
}

/** An API error the app can show: the status and the API's errorCode (text comes from @orvistra/i18n). */
/** One invalid field from a `validation_failed` error: its path and the rule that failed. */
export type ErrorDetail = { field: string; rule: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly errorCode: string,
    readonly requestId?: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(`API ${status} ${errorCode}`);
  }
}

/** What a success carries: the `data` of the `{ data }` envelope, or undefined for a 204. */
export type Payload<T> = [T] extends [never] ? undefined : T extends { data: infer D } ? D : undefined;

/**
 * The one place the response shapes are read. Returns the `data` of a success
 * (undefined for a 204), or throws an ApiError carrying the ErrorResponse's errorCode.
 *
 *   const staff = unwrap(await api.GET("/v1/staff"));
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): Payload<T> {
  const { response } = result;
  if (!response.ok) {
    const error = isErrorResponse(result.error) ? result.error : undefined;
    throw new ApiError(response.status, error?.errorCode ?? "unknown", error?.requestId, error?.details ?? []);
  }
  const body = result.data as { data?: unknown } | undefined;
  return (body?.data ?? undefined) as Payload<T>;
}

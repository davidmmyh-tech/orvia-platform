import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

/**
 * Typed client for the Orvia API, used by the dashboard and admin.
 * Types come from apps/api/openapi.json: run `pnpm api:generate` after an API change.
 */

export type { components, paths };
export type ErrorResponse = components["schemas"]["ErrorResponse"];

const CSRF_COOKIE = "orvia_csrf";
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

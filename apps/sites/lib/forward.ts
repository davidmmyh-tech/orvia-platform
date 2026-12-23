import "server-only";
import { settings } from "./settings";
import { fromOwnOrigin, shopperIp } from "./shopper-request";
import { callApi } from "./storefront-api";
import { resolveStore } from "./stores";

const json = (status: number, errorCode: string, headers?: Record<string, string>): Response =>
  Response.json({ errorCode }, { status, headers: { "cache-control": "no-store", ...headers } });

/**
 * Sends a shopper's call on to the API (docs/features/sites/request-path.md): a store's page only ever
 * talks to its own host, and this is the other half of that. The store comes from the route's
 * `[store]` segment, which only the proxy writes; the shopper's address from the proxy in front.
 * A changing call from any other origin is refused before the API is asked. `cartToken`: the
 * shopper's cart, from its cookie, for a call about it (`chatToken` the same for their chat); `shopperSession`: their account's session, from its cookie; `touch`: where they came from, for an order. The answer is the
 * API's, keys and all, and is never cached.
 */
export async function forward(request: Request, slug: string, path: string, cartToken: string | null = null, shopperSession: string | null = null, touch: string | null = null, chatToken: string | null = null): Promise<Response> {
  if (!fromOwnOrigin(request.method, request.headers.get("origin"), request.headers.get("host"))) return json(403, "forbidden");
  const found = await resolveStore(slug);
  if (found.kind === "unknown") return json(404, "store_not_found");
  if (found.kind === "down") return json(503, "dependency_unavailable", { "retry-after": "30" });
  // The proxy answers these before a route is reached; a route never acts for a store that is not public.
  if (found.kind !== "store") return json(404, "store_not_found");

  const hasBody = !["GET", "HEAD"].includes(request.method);
  let res: Response;
  try {
    res = await callApi(path, {
      method: request.method,
      storeId: found.id,
      shopperIp: shopperIp(request.headers.get("x-forwarded-for"), settings().trustedProxies),
      cartToken,
      chatToken,
      shopperSession,
      touch,
      body: hasBody ? await request.arrayBuffer() : null,
      contentType: hasBody ? request.headers.get("content-type") : null,
    });
  } catch {
    return json(503, "dependency_unavailable", { "retry-after": "30" });
  }
  const headers = new Headers({ "cache-control": "no-store" });
  for (const name of ["content-type", "retry-after", "x-request-id"]) {
    const value = res.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(res.body, { status: res.status, headers });
}

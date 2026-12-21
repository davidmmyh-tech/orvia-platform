import { cookies } from "next/headers";
import { SHOPPER_COOKIE, shopperToken } from "@/lib/account-rules";
import { CART_COOKIE, cartCookie, cartProblemOf, cartToken, readCartForm, withProblem } from "@/lib/cart-rules";
import { forward } from "@/lib/forward";
import { settings } from "@/lib/settings";
import { fromOwnOrigin, shopperIp } from "@/lib/shopper-request";
import { callApi } from "@/lib/storefront-api";
import { CART_PATH } from "@/lib/store-routes";
import { resolveStore } from "@/lib/stores";
import { TOUCH_COOKIE, touchOf } from "@/lib/touch-rules";

type Params = { params: Promise<{ store: string }> };

/** The shopper's cart priced for an address and a way (`zone`, `way`), for the checkout form (docs/features/commerce/checkout.md). */
export async function GET(request: Request, { params }: Params): Promise<Response> {
  const jar = await cookies();
  return forward(request, (await params).store, `/cart${new URL(request.url).search}`, cartToken(jar.get(CART_COOKIE)?.value), shopperToken(jar.get(SHOPPER_COOKIE)?.value));
}

const goTo = (location: string, cookie?: string): Response =>
  new Response(null, { status: 303, headers: { location, "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });

/**
 * A cart form posted by a store's page, which has no script: add the product a product page
 * shows, change or remove a line on the cart page, or put a discount code in or take it out. Then the shopper is sent to the cart (or
 * where the form says), with what went wrong said there. The first add makes the cart and its cookie.
 */
export async function POST(request: Request, { params }: Params): Promise<Response> {
  const fallback = CART_PATH;
  if (!fromOwnOrigin(request.method, request.headers.get("origin"), request.headers.get("host"))) return new Response(null, { status: 403 });
  const form = readCartForm(await request.formData().catch(() => new FormData()), fallback);
  if (!form) return goTo(withProblem(fallback, "failed"));
  const found = await resolveStore((await params).store);
  if (found.kind !== "store") return goTo(withProblem(form.next, "store_not_open"));

  const jar = await cookies();
  const call = {
    storeId: found.id,
    shopperIp: shopperIp(request.headers.get("x-forwarded-for"), settings().trustedProxies),
    cartToken: cartToken(jar.get(CART_COOKIE)?.value),
    shopperSession: shopperToken(jar.get(SHOPPER_COOKIE)?.value),
    touch: touchOf(jar.get(TOUCH_COOKIE)?.value, new Date()),
    contentType: "application/json",
  };
  let res: Response;
  try {
    res =
      form.kind === "add"
        ? await callApi("/cart/lines", { ...call, method: "POST", body: JSON.stringify(form.body) })
        : form.kind === "change"
          ? await callApi(`/cart/lines/${form.lineId}`, { ...call, method: "PATCH", body: JSON.stringify({ quantity: form.quantity }) })
          : form.kind === "code"
            ? await callApi("/cart/code", { ...call, method: "PUT", body: JSON.stringify({ code: form.code }) })
            : await callApi("/cart/code", { ...call, method: "DELETE" });
  } catch {
    return goTo(withProblem(form.next, "failed"));
  }
  if (!res.ok) {
    const errorCode = res.status === 429 ? "rate_limited" : ((await res.json().catch(() => null)) as { errorCode?: string } | null)?.errorCode;
    return goTo(withProblem(form.next, cartProblemOf(errorCode)));
  }
  const made = ((await res.json()) as { data: { token: string | null } }).data.token;
  const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  return goTo(form.next, made ? cartCookie(made, secure) : undefined);
}

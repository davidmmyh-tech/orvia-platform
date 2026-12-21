import { cookies } from "next/headers";
import { SHOPPER_COOKIE, shopperToken } from "@/lib/account-rules";
import { CART_COOKIE, cartCookie, cartToken } from "@/lib/cart-rules";
import { forward } from "@/lib/forward";
import { TOUCH_COOKIE, touchOf } from "@/lib/touch-rules";

/**
 * The checkout form's order, sent on to the API with the shopper's cart (docs/features/commerce/checkout.md).
 * Once it is placed the cart is gone, and so is its cookie; an order to be paid online keeps its
 * cart until it is paid (online-payment.md), so the cookie stays.
 */
export async function POST(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const jar = await cookies();
  const res = await forward(request, (await params).store, "/orders", cartToken(jar.get(CART_COOKIE)?.value), shopperToken(jar.get(SHOPPER_COOKIE)?.value), touchOf(jar.get(TOUCH_COOKIE)?.value, new Date()));
  const online = res.ok && ((await res.clone().json().catch(() => null)) as { data?: { payUrl?: string | null } } | null)?.data?.payUrl;
  if (res.ok && !online) {
    const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
    res.headers.append("set-cookie", cartCookie(null, secure));
  }
  return res;
}

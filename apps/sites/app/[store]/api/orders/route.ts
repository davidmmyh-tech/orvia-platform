import { cookies } from "next/headers";
import { CART_COOKIE, cartCookie, cartToken } from "@/lib/cart-rules";
import { forward } from "@/lib/forward";

/**
 * The checkout form's order, sent on to the API with the shopper's cart (docs/features/commerce/checkout.md).
 * Once it is placed the cart is gone, and so is its cookie.
 */
export async function POST(request: Request, { params }: { params: Promise<{ store: string }> }): Promise<Response> {
  const token = cartToken((await cookies()).get(CART_COOKIE)?.value);
  const res = await forward(request, (await params).store, "/orders", token);
  if (res.ok) {
    const secure = new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
    res.headers.append("set-cookie", cartCookie(null, secure));
  }
  return res;
}

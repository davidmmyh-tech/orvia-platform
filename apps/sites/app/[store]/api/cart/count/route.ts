import { cookies } from "next/headers";
import { SHOPPER_COOKIE, shopperToken } from "@/lib/account-rules";
import { CART_COOKIE, cartToken } from "@/lib/cart-rules";
import { callApi } from "@/lib/storefront-api";
import { resolveStore } from "@/lib/stores";

type Params = { params: Promise<{ store: string }> };

const answer = (count: number): Response => Response.json({ count }, { headers: { "cache-control": "no-store" } });

/**
 * How many items the shopper's cart holds, for the mark on the cart's link in the store's header
 * (`CartCount`, docs/features/commerce/checkout.md, "The cart page"). One shopper's, so asked by
 * the browser and never drawn into a kept page. With no cart and no account the answer is 0 and
 * the API is not asked; when it cannot be read the answer is 0 too, as the mark is only a hint.
 */
export async function GET(_request: Request, { params }: Params): Promise<Response> {
  const jar = await cookies();
  const cart = cartToken(jar.get(CART_COOKIE)?.value);
  const session = shopperToken(jar.get(SHOPPER_COOKIE)?.value);
  if (!cart && !session) return answer(0);
  const found = await resolveStore((await params).store);
  if (found.kind !== "store") return answer(0);
  try {
    const res = await callApi("/cart", { storeId: found.id, cartToken: cart, shopperSession: session });
    if (!res.ok) return answer(0);
    return answer(((await res.json()) as { data: { count: number } }).data.count);
  } catch {
    return answer(0);
  }
}

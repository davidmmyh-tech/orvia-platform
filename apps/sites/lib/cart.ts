/**
 * A shopper's cart and a placed order, read for the platform's pages (docs/features/commerce/checkout.md).
 * Never kept: each is one shopper's. Server only.
 */
import "server-only";
import { cookies, headers } from "next/headers";
import { CART_COOKIE, type CartData, cartToken, type OrderData } from "./cart-rules";
import { settings } from "./settings";
import { shopperIp } from "./shopper-request";
import { callApi } from "./storefront-api";

/** The shopper's cart as it is now, or "failed" when the API could not say. No cookie: the empty cart. */
export async function readCart(storeId: string): Promise<CartData | "failed"> {
  const token = cartToken((await cookies()).get(CART_COOKIE)?.value);
  const ip = shopperIp((await headers()).get("x-forwarded-for"), settings().trustedProxies);
  try {
    const res = await callApi("/cart", { storeId, shopperIp: ip, cartToken: token });
    return res.ok ? ((await res.json()) as { data: CartData }).data : "failed";
  } catch {
    return "failed";
  }
}

/** An order, to whoever holds its link: null when the reference and its secret open nothing. */
export async function readOrder(storeId: string, reference: string, token: string): Promise<OrderData | null | "failed"> {
  if (!/^[A-Z0-9]{8}$/.test(reference) || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  try {
    const res = await callApi(`/orders/${reference}?${new URLSearchParams({ token }).toString()}`, { storeId });
    if (res.status === 404) return null;
    return res.ok ? ((await res.json()) as { data: OrderData }).data : "failed";
  } catch {
    return "failed";
  }
}

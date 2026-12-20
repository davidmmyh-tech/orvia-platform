/**
 * A shopper's cart, a placed order and their account, read for the platform's pages (docs/features/commerce/checkout.md, shopper-accounts.md).
 * Never kept: each is one shopper's. Server only.
 */
import "server-only";
import { cookies, headers } from "next/headers";
import { type AccountData, SHOPPER_COOKIE, shopperToken } from "./account-rules";
import { CART_COOKIE, type CartData, cartToken, type OrderData } from "./cart-rules";
import { settings } from "./settings";
import { shopperIp } from "./shopper-request";
import { callApi } from "./storefront-api";

/** The shopper's cart as it is now, or "failed" when the API could not say. No cookie: the empty cart. */
export async function readCart(storeId: string): Promise<CartData | "failed"> {
  const jar = await cookies();
  const token = cartToken(jar.get(CART_COOKIE)?.value);
  const ip = shopperIp((await headers()).get("x-forwarded-for"), settings().trustedProxies);
  try {
    const res = await callApi("/cart", { storeId, shopperIp: ip, cartToken: token, shopperSession: shopperToken(jar.get(SHOPPER_COOKIE)?.value) });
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

/**
 * An order waiting for its online payment, after asking the store's gateway where it stands: the
 * shopper is back from the gateway's page. "failed": the API could not be reached; the page shows the order as read.
 */
export async function checkOrderPayment(storeId: string, reference: string, token: string): Promise<OrderData | null | "failed"> {
  try {
    const res = await callApi(`/orders/${reference}/payment-check?${new URLSearchParams({ token }).toString()}`, { storeId, method: "POST" });
    if (res.status === 404) return null;
    return res.ok ? ((await res.json()) as { data: OrderData }).data : "failed";
  } catch {
    return "failed";
  }
}

/** The signed-in shopper's account in this store: null for a guest, a session that ended included. */
export async function readAccount(storeId: string): Promise<AccountData | null | "failed"> {
  const session = shopperToken((await cookies()).get(SHOPPER_COOKIE)?.value);
  if (!session) return null;
  try {
    const res = await callApi("/account", { storeId, shopperSession: session });
    if (res.status === 401) return null;
    return res.ok ? ((await res.json()) as { data: AccountData }).data : "failed";
  } catch {
    return "failed";
  }
}

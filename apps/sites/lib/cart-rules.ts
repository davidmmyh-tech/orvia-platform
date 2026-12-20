/**
 * A shopper's cart and order as the store's host handles them (docs/features/commerce/checkout.md):
 * the cookie that holds the cart, the forms a page posts with no script, where the shopper is sent
 * after, and the message an order sends through chat. The API decides every rule; this reads and
 * writes only. Pure.
 */
import type { Localized, PictureFacts } from "@orvistra/templates";

/** The cookie on the store's own host: no other store's host is sent it. */
export const CART_COOKIE = "orvistra_cart";
/** As long as the API keeps a cart nobody touches (`CART_KEEP_DAYS` in `checkout-rules.ts`). */
export const CART_COOKIE_DAYS = 30;
/** What a cart's token looks like (the API's `isSecret`): anything else is not sent on. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** An answer's input on a product's form is named `answer.<field id>`. */
export const ANSWER_PREFIX = "answer.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const cartToken = (cookie: string | undefined): string | null => (cookie && TOKEN.test(cookie) ? cookie : null);

/** The cookie that keeps a new cart, or forgets one (`token` null). Secure where the visitor came over https. */
export function cartCookie(token: string | null, secure: boolean): string {
  const age = token ? CART_COOKIE_DAYS * 24 * 60 * 60 : 0;
  return [`${CART_COOKIE}=${token ?? ""}`, "Path=/", `Max-Age=${String(age)}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; ");
}

export type CartForm =
  | { kind: "add"; next: string; body: { variantId: string; quantity: number; answers: Record<string, string> } }
  | { kind: "change"; next: string; lineId: string; quantity: number }
  | { kind: "code"; next: string; code: string }
  | { kind: "uncode"; next: string };

/** The longest code a shopper can type: the API's own bound is shorter and says the rest. */
const CODE_MAX = 64;

/** Where a form sends the shopper after: an address on this host only, never another site. */
export function nextOf(value: FormDataEntryValue | null, fallback: string): string {
  const text = typeof value === "string" ? value : "";
  return text.startsWith("/") && !text.startsWith("//") && !text.includes("\\") ? text : fallback;
}

const count = (value: FormDataEntryValue | null): number | null => {
  const text = typeof value === "string" ? value.trim() : "";
  return /^\d{1,3}$/.test(text) ? Number(text) : null;
};

/** A posted cart form, or null when it does not read (the API is then not asked). */
export function readCartForm(form: FormData, fallback: string): CartForm | null {
  const next = nextOf(form.get("next"), fallback);
  if (form.has("removeCode")) return { kind: "uncode", next };
  const code = form.get("code");
  if (code !== null) {
    const typed = typeof code === "string" ? code.trim() : "";
    return typed && typed.length <= CODE_MAX ? { kind: "code", next, code: typed } : null;
  }
  const lineId = form.get("lineId");
  if (typeof lineId === "string") {
    const quantity = count(form.get("quantity"));
    return UUID.test(lineId) && quantity !== null ? { kind: "change", next, lineId, quantity } : null;
  }
  const variantId = form.get("variantId");
  const quantity = count(form.get("quantity"));
  if (typeof variantId !== "string" || !UUID.test(variantId) || quantity === null || quantity < 1) return null;
  const answers: Record<string, string> = {};
  for (const [name, value] of form.entries()) {
    const id = name.startsWith(ANSWER_PREFIX) ? name.slice(ANSWER_PREFIX.length) : "";
    if (UUID.test(id) && typeof value === "string" && value.trim()) answers[id] = value;
  }
  return { kind: "add", next, body: { variantId, quantity, answers } };
}

/** The refusals the cart page explains; anything else is a general failure. */
export const CART_PROBLEMS = ["product_unavailable", "not_enough_stock", "discount_code_unknown", "discount_used_up", "store_not_open", "rate_limited", "failed"] as const;
export type CartProblem = (typeof CART_PROBLEMS)[number];
export const cartProblemOf = (errorCode: string | null | undefined): CartProblem => (CART_PROBLEMS as readonly string[]).find((known) => known === errorCode) as CartProblem | undefined ?? "failed";

/** The cart page with what went wrong said on it. */
export const withProblem = (address: string, problem: CartProblem): string => `${address}${address.includes("?") ? "&" : "?"}problem=${problem}`;

/** A WhatsApp link to the store's number with the message written in. `phone` is as the API keeps it: `+` and digits. */
export const chatLink = (phone: string, message: string): string => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;

export interface OrderMessageLine {
  quantity: number;
  title: string;
  options: string;
}

/** The order as a message: its reference and store, a line each, and the total. Written in the page's language by the caller's texts. */
export function orderMessage(opening: string, lines: readonly OrderMessageLine[], closing: string): string {
  return [opening, ...lines.map((line) => `${String(line.quantity)} × ${line.title}${line.options ? ` (${line.options})` : ""}`), closing].join("\n");
}

/** The API's answers (`apps/api/src/modules/core/commerce/domain/checkout.dto.ts`). */
export interface CartLineData {
  id: string;
  productKey: string;
  productSlug: string;
  variantId: string;
  title: Localized;
  options: Array<{ name: Localized; value: Localized }>;
  answers: Array<{ label: Localized; answer: string }>;
  picture: string | null;
  quantity: number;
  state: "available" | "fewer_left" | "unavailable";
  counted: number;
  unitPrice: number | null;
  lineTotal: number;
}
export interface CartWayData {
  id: string;
  kind: "delivery" | "pickup";
  name: Localized;
  cost: number;
  freeOver: number | null;
  deliveryTime: Localized;
  pickupAddress: Localized | null;
}
/** The one discount applied, and what it takes off. */
export interface DiscountData {
  kind: "code" | "automatic";
  code: string | null;
  name: Localized;
  amount: number;
}
export interface CartData {
  token: string | null;
  currency: string | null;
  minorUnits: number;
  lines: CartLineData[];
  count: number;
  subtotal: number;
  discount: DiscountData | null;
  /** The code the shopper added, and whether it is the one applied. */
  code: { code: string; state: "applied" | "beaten" | "minimum" | "no_products" | "used_up" | "unavailable"; minimumSubtotal: number | null } | null;
  ways: CartWayData[];
  way: string | null;
  shipping: number;
  total: number;
  blocked: "empty" | "nothing_available" | "no_way" | null;
  chatOffered: boolean;
  /** Paying online on the store's own gateway; null: cash only. */
  onlinePayment: { simulated: boolean } | null;
  pictureFacts: Record<string, PictureFacts>;
}
export interface OrderData {
  reference: string;
  status: string;
  paymentMethod: "cash" | "online";
  paymentStatus: "unpaid" | "paid" | "refunded";
  /** For an order paid online: where its payment stands. */
  payment: { state: "starting" | "pending" | "paid" | "failed" | "expired" | "refunded"; payUrl: string | null; holdUntil: string } | null;
  channel: "website" | "chat" | "typed";
  placedAt: string;
  /** Each status the order reached, the first first. */
  steps: Array<{ status: string; at: string }>;
  /** Once shipped, what the store gave. */
  courier: string | null;
  trackingNumber: string | null;
  currency: string;
  minorUnits: number;
  lines: Array<{ title: Localized; options: Array<{ name: Localized; value: Localized }>; answers: Array<{ label: Localized; answer: string }>; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  discount: DiscountData | null;
  shipping: number;
  total: number;
  way: CartWayData;
  shopperName: string;
  chatPhone: string | null;
}

/**
 * What the order's page says about paying (online-payment.md): the box to pay while it waits, how
 * an unpaid one ended, or how a paid one stands. The API decides; this only picks the words.
 */
export type OrderPaymentNote = "cash" | "pay" | "ended" | "failed" | "paid" | "refund" | "refunded";
const ENDED = new Set(["cancelled", "declined", "refused_at_delivery", "returned"]);
export function orderPaymentNote(order: Pick<OrderData, "status" | "paymentMethod" | "paymentStatus" | "payment">): OrderPaymentNote {
  if (order.paymentMethod !== "online") return "cash";
  if (order.paymentStatus === "refunded") return "refunded";
  if (order.paymentStatus === "paid") return ENDED.has(order.status) ? "refund" : "paid";
  if (order.status === "awaiting_payment" && order.payment?.payUrl) return "pay";
  return order.payment?.state === "failed" ? "failed" : "ended";
}

/** A discount's line: "Discount · SAVE10", or its name for one with no code, or the word alone. */
export function discountLine(word: string, discount: DiscountData, say: (text: Localized) => string): string {
  const label = discount.code ?? say(discount.name).trim();
  return label ? `${word} · ${label}` : word;
}

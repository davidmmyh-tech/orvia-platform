/**
 * The rules of a store's cart and checkout (docs/features/commerce/checkout.md): what a cart line
 * still counts for, which shipping ways fit an address and at what price, what a total is, and
 * how an order is named. Pure: no database, no clock.
 */
import { isAvailable, shownPrice } from "./store-catalog-rules";

/** An untouched cart is deleted after this many days (retention `commerce.carts`). */
export const CART_KEEP_DAYS = 30;
/** How long the key a browser sends with placing an order is kept: pressing twice in this time makes one order. */
export const PLACING_KEY_HOURS = 24;
/** Orders one shopper's address may place in one store in an hour. */
export const ORDERS_PER_IP_HOUR = 10;
/** Orders one phone, and one email, may place in one store in a day. Fake orders cost the merchant a look, never stock. */
export const ORDERS_PER_CONTACT_DAY = 5;
/** Cart changes one shopper may make in one store in a minute. */
export const CART_CHANGES_PER_MINUTE = 60;

export const MAX_SHIPPING_WAYS = 20;
export const WAY_NAME_MAX = 60;
export const DELIVERY_TIME_MAX = 60;
export const PICKUP_ADDRESS_MAX = 300;

/** An order's reference: 8 letters and digits that cannot be read as one another, drawn at random. */
const REFERENCE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const REFERENCE_LENGTH = 8;
export const isReference = (value: string): boolean => new RegExp(`^[${REFERENCE_LETTERS}]{${REFERENCE_LENGTH}}$`).test(value);

/** A reference from random bytes (one per letter). Each letter takes a byte modulo the alphabet: a small bias, harmless for a name. */
export function referenceOf(bytes: Uint8Array): string {
  if (bytes.length < REFERENCE_LENGTH) throw new Error("referenceOf needs a byte per letter");
  return Array.from(bytes.subarray(0, REFERENCE_LENGTH), (byte) => REFERENCE_LETTERS[byte % REFERENCE_LETTERS.length]).join("");
}

/** Where a cart line stands now: buyable as it is, buyable in a smaller number, or not at all. */
export type LineState = "available" | "fewer_left" | "unavailable";

interface LineFacts {
  quantity: number;
  variant: { price: number | null; salePrice: number | null; stock: number | null; archivedAt: Date | null };
  product: { publishedAt: Date | null; archivedAt: Date | null };
}

/**
 * What a line counts for now. A product taken off the store, a variant archived or one with no
 * price or no stock left is shown and not counted; fewer left than asked counts what is left.
 */
export function lineNow({ quantity, variant, product }: LineFacts): { state: LineState; counted: number; unitPrice: number | null } {
  const shown = product.publishedAt !== null && product.archivedAt === null && variant.archivedAt === null;
  const price = shownPrice(variant);
  if (!shown || !price || !isAvailable(variant)) return { state: "unavailable", counted: 0, unitPrice: price?.price ?? null };
  const counted = Math.min(quantity, variant.stock!);
  return { state: counted < quantity ? "fewer_left" : "available", counted, unitPrice: price.price };
}

/** Whether `quantity` more of a variant may go in a cart: it must be buyable and not more than its stock. */
export const canAdd = (variant: LineFacts["variant"], product: LineFacts["product"], quantity: number): "ok" | "unavailable" | "not_enough_stock" => {
  const now = lineNow({ quantity, variant, product });
  if (now.state === "unavailable") return "unavailable";
  return now.state === "fewer_left" ? "not_enough_stock" : "ok";
};

export interface WayFacts {
  id: string;
  kind: "delivery" | "pickup";
  price: number;
  freeOver: number | null;
  zones: readonly string[];
}

/** Whether a way reaches a zone: a pick-up reaches every shopper; a delivery its zones, or everywhere when it lists none. */
export const reaches = (way: Pick<WayFacts, "kind" | "zones">, zone: string | null): boolean => way.kind === "pickup" || way.zones.length === 0 || (zone !== null && way.zones.includes(zone));

/** What a way costs for an order whose products come to `subtotal`: free at or over its amount. */
export const wayPrice = (way: Pick<WayFacts, "price" | "freeOver">, subtotal: number): number => (way.freeOver !== null && subtotal >= way.freeOver ? 0 : way.price);

/**
 * The ways that fit a zone, each with its price for this subtotal, in the merchant's order, and the
 * one chosen: the shopper's when it fits, else the cheapest (the first of equals). Null: none fits.
 */
export function waysFor<W extends WayFacts>(ways: readonly W[], zone: string | null, subtotal: number, wanted: string | null): { fitting: (W & { cost: number })[]; chosen: (W & { cost: number }) | null } {
  const fitting = ways.filter((way) => reaches(way, zone)).map((way) => ({ ...way, cost: wayPrice(way, subtotal) }));
  const asked = fitting.find((way) => way.id === wanted);
  const cheapest = fitting.reduce<(W & { cost: number }) | null>((best, way) => (best === null || way.cost < best.cost ? way : best), null);
  return { fitting, chosen: asked ?? cheapest };
}

/** The shopper's answers to a product's questions, checked: required ones written, none too long, unknown ones dropped. */
export function readAnswers(fields: readonly { id: string; required: boolean; maxLength: number }[], given: Record<string, unknown>): { answers: Record<string, string> } | { missing: string[] } | { tooLong: string[] } {
  const answers: Record<string, string> = {};
  const missing: string[] = [];
  const tooLong: string[] = [];
  for (const field of fields) {
    const raw = given[field.id];
    const value = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
    if (!value) {
      if (field.required) missing.push(field.id);
    } else if (value.length > field.maxLength) tooLong.push(field.id);
    else answers[field.id] = value;
  }
  if (missing.length > 0) return { missing };
  if (tooLong.length > 0) return { tooLong };
  return { answers };
}

/** Two lines of the same variant are one when their answers are the same. */
export const sameAnswers = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

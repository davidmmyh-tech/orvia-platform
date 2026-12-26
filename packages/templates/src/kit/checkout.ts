import { z } from "zod";
import { type Language, languagePrefix } from "./localized.ts";
import { EGYPT_GOVERNORATES, type Governorate, type Place } from "./places-eg.ts";

/**
 * What a shopper gives at checkout (docs/features/commerce/checkout.md): their name, phone and
 * email, an address in the form the store's country uses, and a note. The API reads every order
 * with these; the store's form and the dashboard repeat them only to say what is wrong before
 * sending. Pure.
 */
export const CHECKOUT_BOUNDS = {
  name: 80,
  phone: 24,
  email: 254,
  note: 500,
  /** The street, building and floor: one line. */
  line: 200,
  /** A city, or an area the list does not have, typed. */
  place: 80,
  /** Of one line of a cart. */
  quantity: 99,
  /** In one cart. */
  lines: 50,
} as const;

/** The countries whose addresses are picked from a list of places, and the list. Elsewhere a city is typed. */
const PLACE_LISTS: Partial<Record<string, readonly Governorate[]>> = { EG: EGYPT_GOVERNORATES };
export const placesOf = (country: string): readonly Governorate[] | null => PLACE_LISTS[country] ?? null;

/** The area to pick when the shopper's is not in the list: they type it. */
export const OTHER_AREA = "other";

const ARABIC_DIGITS = /[\u0660-\u0669\u06f0-\u06f9]/g;
const latinDigit = (digit: string): string => String((digit.codePointAt(0)! - (digit >= "\u06f0" ? 0x06f0 : 0x0660)) % 10);
/** A number as typed, in Latin digits and without the spaces, dashes, dots and brackets people put in one. */
export const latinDigits = (text: string): string => text.replace(ARABIC_DIGITS, latinDigit).replace(/[\s\-().]/g, "");

/**
 * A phone as it is kept: `+` and its digits, or null when it is not a phone of the kind the store
 * takes. A store in Egypt takes an Egyptian mobile, written any usual way (01…, +20…, 0020…, Arabic
 * digits); any other store takes an international number (+ or 00, then 8 to 15 digits).
 */
export function phoneOf(country: string, text: string): string | null {
  const digits = latinDigits(text);
  if (country === "EG") {
    const mobile = /^(?:\+20|0020|20)?0?(1[0125]\d{8})$/.exec(digits);
    return mobile ? `+20${mobile[1]!}` : null;
  }
  const international = /^(?:\+|00)([1-9]\d{7,14})$/.exec(digits);
  return international ? `+${international[1]!}` : null;
}

/** An address as an order keeps it: the place's names copied, so a later list change rewrites no order. */
export interface PlacedAddress {
  governorate: Place | null;
  /** The listed area, or the typed one (`key` is `other`). */
  area: Place | null;
  /** In a country with no place list. */
  city: string | null;
  line: string;
}

/** What the form sends. In a country with a place list: `governorate` and `area` (or `other` and `areaText`); elsewhere `city`. */
export interface AddressInput {
  governorate?: string;
  area?: string;
  areaText?: string;
  city?: string;
  line?: string;
}

/** A problem with an address, by the field it is about. */
export type AddressProblem = { field: keyof AddressInput; problem: "required" | "unknown" | "too_long" };

/** The address read for a store's country, or the problems with it. */
export function readAddress(country: string, input: AddressInput): { address: PlacedAddress } | { problems: AddressProblem[] } {
  const problems: AddressProblem[] = [];
  const text = (field: keyof AddressInput, max: number): string => {
    const value = (input[field] ?? "").trim();
    if (!value) problems.push({ field, problem: "required" });
    else if (value.length > max) problems.push({ field, problem: "too_long" });
    return value;
  };
  const line = text("line", CHECKOUT_BOUNDS.line);
  const places = placesOf(country);
  if (!places) {
    const city = text("city", CHECKOUT_BOUNDS.place);
    return problems.length > 0 ? { problems } : { address: { governorate: null, area: null, city, line } };
  }
  const governorate = places.find((place) => place.key === input.governorate);
  if (!input.governorate) problems.push({ field: "governorate", problem: "required" });
  else if (!governorate) problems.push({ field: "governorate", problem: "unknown" });
  let area: Place | null = null;
  if (governorate) {
    if (!input.area) problems.push({ field: "area", problem: "required" });
    else if (input.area === OTHER_AREA) {
      const typed = text("areaText", CHECKOUT_BOUNDS.place);
      if (typed) area = { key: OTHER_AREA, name: { en: typed, ar: typed } };
    } else {
      area = governorate.areas.find((place) => place.key === input.area) ?? null;
      if (!area) problems.push({ field: "area", problem: "unknown" });
    }
  }
  if (problems.length > 0 || !governorate) return { problems };
  return { address: { governorate: { key: governorate.key, name: governorate.name }, area, city: null, line } };
}

/** The shopper's own details. Name, phone and email are all required (plan 10, part F). */
export const shopperSchema = (country: string) =>
  z.object({
    name: z.string().trim().min(1).max(CHECKOUT_BOUNDS.name),
    phone: z
      .string()
      .max(CHECKOUT_BOUNDS.phone)
      .transform((text, context) => {
        const phone = phoneOf(country, text);
        if (!phone) context.addIssue({ code: "custom", message: "phone" });
        return phone ?? text;
      }),
    email: z.string().trim().toLowerCase().max(CHECKOUT_BOUNDS.email).pipe(z.email()),
    note: z.string().trim().max(CHECKOUT_BOUNDS.note).default(""),
  });
export type ShopperInput = z.input<ReturnType<typeof shopperSchema>>;
export type Shopper = z.output<ReturnType<typeof shopperSchema>>;

/**
 * The shopper's page for a placed order, on the store's host, in the order's language: the link
 * on the confirmation and in every email about it (docs/features/commerce/orders.md). The token is
 * the order's secret: whoever holds the link sees the order, never its phone or email.
 */
export const ORDER_PAGE_PATH = "/order";
export const orderPageAddress = (language: Language, defaultLanguage: Language, reference: string, token: string): string =>
  `${languagePrefix(language, defaultLanguage)}${ORDER_PAGE_PATH}?${new URLSearchParams({ ref: reference, token }).toString()}`;

/**
 * The rules of a shopper's account in a store (docs/features/commerce/shopper-accounts.md): its
 * sign-in code, how many may be asked for, and how many addresses it keeps. Pure.
 */
import { randomInt } from "node:crypto";
import type { PlacedAddress } from "@orvistra/templates";

/** A sign-in code: six digits, good for 10 minutes and 5 tries, one at a time per store and email. */
export const CODE_DIGITS = 6;
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;

/**
 * Anyone can type anyone's email, so asking for codes is counted three ways, each in its own hour:
 * per store and email, per shopper's address (in every store), and per store.
 */
export const CODES_PER_EMAIL_HOUR = 5;
export const CODES_PER_IP_HOUR = 20;
export const CODES_PER_STORE_HOUR = 300;

/** Addresses one account keeps. */
export const ADDRESSES_MAX = 10;
/** What an email may be: the checkout's own bound. */
export const EMAIL_MAX = 254;

/** An email as accounts keep it: trimmed, lower case. */
export const normalEmail = (email: string): string => email.trim().toLowerCase();

/** A loose check, as the checkout makes: the code sent is what proves the email. */
export const isEmail = (email: string): boolean => email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** A fresh code, zero-padded. `random` is for tests. */
export function newCode(random: (max: number) => number = randomInt): string {
  return String(random(10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
}

/** What a typed code looks like: Arabic digits read as Latin, spaces ignored. Null when it cannot be a code. */
export function typedCode(typed: string): string | null {
  const digits = typed.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\s/g, "");
  return new RegExp(`^\\d{${String(CODE_DIGITS)}}$`).test(digits) ? digits : null;
}

/** The hour a count belongs to. */
export const hourOf = (now: Date): number => Math.floor(now.getTime() / (60 * 60 * 1000));

/** A saved address as the checkout's form takes it back. */
export function addressInputOf(address: PlacedAddress): { governorate?: string; area?: string; areaText?: string; city?: string; line: string } {
  return {
    ...(address.governorate ? { governorate: address.governorate.key } : {}),
    ...(address.area ? (address.area.key === "other" ? { area: "other", areaText: address.area.name.en } : { area: address.area.key }) : {}),
    ...(address.city ? { city: address.city } : {}),
    line: address.line,
  };
}

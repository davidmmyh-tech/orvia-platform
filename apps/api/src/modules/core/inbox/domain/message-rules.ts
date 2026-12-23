/**
 * What a shopper's message must hold, and how what they typed is kept (docs/features/sites/messages.md).
 * Pure: the storefront form checks the same bounds before sending (apps/sites, message-rules.ts).
 */
import { phoneOf } from "@orvistra/templates";
import { STORE_COUNTRY } from "@/modules/core/commerce/commerce.module";

export const STORE_MESSAGE_KINDS = ["complaint", "feedback", "question"] as const;
export type StoreMessageKindKey = (typeof STORE_MESSAGE_KINDS)[number];
export const STORE_MESSAGE_STATUSES = ["new", "read", "done"] as const;
export type StoreMessageStatusKey = (typeof STORE_MESSAGE_STATUSES)[number];
export const STORE_MESSAGE_SOURCES = ["contact", "chat_away"] as const;
export type StoreMessageSourceKey = (typeof STORE_MESSAGE_SOURCES)[number];
export const MESSAGE_LANGUAGES = ["en", "ar"] as const;

export const MESSAGE_BOUNDS = { body: 2000, name: 120, email: 254, phone: 32 } as const;
/** A shopper's messages to one store, an hour: enough to say it, too few to flood the merchant. */
export const MESSAGES_PER_HOUR = 5;
/** A shopper's message is deleted this long after its last change (decided 2026-12-22). */
export const MESSAGE_KEEP_DAYS = 90;

export interface TypedContact {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

export type ContactCheck = { ok: true; name: string | null; email: string | null; phone: string | null } | { ok: false; field: "email" | "phone"; rule: "required" | "invalid" };

/**
 * The contact a shopper left, as it is kept: at least an email or a phone; the email lowercased,
 * the phone as `phoneOf` keeps it (an Egyptian mobile, since every store is in Egypt). Empty means none.
 */
export function contactOf(typed: TypedContact): ContactCheck {
  const name = typed.name?.trim() || null;
  const email = typed.email?.trim().toLowerCase() || null;
  const phoneText = typed.phone?.trim() || null;
  if (!email && !phoneText) return { ok: false, field: "email", rule: "required" };
  const phone = phoneText === null ? null : phoneOf(STORE_COUNTRY, phoneText);
  if (phoneText !== null && phone === null) return { ok: false, field: "phone", rule: "invalid" };
  return { ok: true, name, email, phone };
}

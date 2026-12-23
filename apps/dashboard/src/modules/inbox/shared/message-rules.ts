/**
 * How the merchant answers a shopper (sites/messages.md): outside Orvistra, by the email or the
 * phone the shopper left. The links a message offers, from what it holds. Pure.
 */
import type { StoreMessage } from "./inbox.service";

export interface ReplyLinks {
  email: string | null;
  call: string | null;
  whatsapp: string | null;
}

export function replyLinks(message: Pick<StoreMessage, "email" | "phone">): ReplyLinks {
  // The API keeps a phone as `+` and its digits; WhatsApp's address takes the digits alone.
  const digits = message.phone?.replace(/\D/g, "") ?? "";
  return {
    email: message.email ? `mailto:${message.email}` : null,
    call: message.phone ? `tel:${message.phone}` : null,
    whatsapp: digits ? `https://wa.me/${digits}` : null,
  };
}

/** A count in the person's digits. */
export const formatCount = (count: number, locale: string): string => new Intl.NumberFormat(locale).format(count);

/** When a message was written, as the person reads it. */
export const formatWhen = (at: string, locale: string): string => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(at));

type Pages = { pages: Array<{ items: StoreMessage[] }>; pageParams: unknown[] };

/**
 * A list as it is once a message's status is saved, for an optimistic change: the message takes
 * its new status, and leaves a list it no longer belongs in (done ones are not open, and back).
 */
export function withStatus<T extends Pages>(list: T, change: { messageId: string; status: StoreMessage["status"] }, shown: "open" | "done"): T {
  const belongs = shown === "done" ? change.status === "done" : change.status !== "done";
  return {
    ...list,
    pages: list.pages.map((page) => ({
      ...page,
      items: page.items.flatMap((item) => (item.id !== change.messageId ? [item] : belongs ? [{ ...item, status: change.status }] : [])),
    })),
  };
}

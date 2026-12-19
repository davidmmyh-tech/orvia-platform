/**
 * How the admin names what is in the outbox (outbox.md): each kind of row, and each failure code
 * the API keeps. Pure. A kind or a code this app does not know yet is still named, never shown raw alone.
 */
import type { OutboxMessage } from "../../shared/monitoring.service";

const KINDS: Record<string, string> = {
  "store.changed": "A store's pages and pictures",
};

export const kindLabel = (kind: string): string => KINDS[kind] ?? `Other (${kind})`;

/** A failure code as staff read it. */
export function failureLabel(code: string | null): string {
  if (!code) return "";
  const status = /^sites_status_(\d{3})$/.exec(code);
  if (status) return `The stores app answered ${status[1]!}`;
  if (code === "sites_timeout" || code === "timeout") return "No answer in time";
  if (code === "sites_unreachable") return "The stores app could not be reached";
  if (code === "no_sender") return "Nothing on this server sends this kind";
  return "Failed";
}

/** What a row is about, from its ids: a store and the addresses it touched. */
export function subjectOf(message: Pick<OutboxMessage, "payload">): string {
  const { storeId, slugs } = message.payload as { storeId?: unknown; slugs?: unknown };
  const addresses = Array.isArray(slugs) ? slugs.filter((slug): slug is string => typeof slug === "string") : [];
  if (addresses.length > 0) return addresses.join(", ");
  return typeof storeId === "string" ? storeId : "";
}

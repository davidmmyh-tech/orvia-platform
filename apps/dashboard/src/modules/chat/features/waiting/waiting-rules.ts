import type { WaitingItem } from "../../shared/chat.service";
import type { WorkKind } from "../../shared/work-card";

/** The rows of what waits for the person (ai-and-chat.md, What's waiting for me). Pure. */

/** One row of the list: one card, and what the row says before it is opened. */
export interface WaitingRow {
  key: string;
  kind: WorkKind;
  id: string;
  role: string;
  /** Empty: the kind says what it is. */
  title: string;
  /** How much of it waits for an answer, and how much stopped. */
  review: number;
  stopped: number;
}

/**
 * One row per card: a campaign's plan or tasks are one row, however many drafts it has. A page has
 * its own card, a campaign's too, as it is published on its own. In the API's order.
 */
export function waitingRows(items: readonly WaitingItem[]): WaitingRow[] {
  const rows = new Map<string, WaitingRow>();
  for (const item of items) {
    const row = rowOf(item);
    const known = rows.get(row.key);
    if (known) {
      known.review += row.review;
      known.stopped += row.stopped;
    } else rows.set(row.key, row);
  }
  return [...rows.values()];
}

function rowOf(item: WaitingItem): WaitingRow {
  const counts = item.state === "review" ? { review: 1, stopped: 0 } : { review: 0, stopped: 1 };
  const campaign = item.kind === "plan" ? item.id : item.kind === "task" ? item.campaignId : null;
  if (campaign) return { key: `campaign:${campaign}`, kind: "campaign", id: campaign, role: "chat", title: item.campaignTitle ?? item.title, ...counts };
  const kind = item.kind === "plan" ? "campaign" : item.kind;
  // A store has one proposal open at a time, and changes asked for on it start another run: the row stays the same one.
  return { key: kind === "site_fill" ? kind : `${kind}:${item.id}`, kind, id: item.id, role: item.role, title: item.title, ...counts };
}

/**
 * The rows to show while the list is open: what waits now, and in its place what was opened here
 * and no longer waits, so the person sees what became of what they just answered.
 */
export function keepOpened(before: readonly WaitingRow[], now: readonly WaitingRow[], opened: ReadonlySet<string>): WaitingRow[] {
  const byKey = new Map(now.map((row) => [row.key, row]));
  const kept = before.flatMap((row) => {
    const current = byKey.get(row.key);
    return current ? [current] : opened.has(row.key) ? [{ ...row, review: 0, stopped: 0 }] : [];
  });
  const known = new Set(kept.map((row) => row.key));
  return [...kept, ...now.filter((row) => !known.has(row.key))];
}

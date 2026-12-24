/**
 * What to tell a person about the Store manager's drafts as they move (commerce/store-manager.md,
 * Notices): one it started on, one ready to look at, one that failed. Worked out by comparing the
 * drafts with how they stood the last time they were read. Pure.
 */
import type { ProductDraft } from "../../shared/catalog.service";

export type DraftNoticeKind = "started" | "ready" | "failed";
export interface DraftNotice {
  kind: DraftNoticeKind;
  /** The drafts it is about: several of one kind are told as one notice. */
  drafts: ProductDraft[];
}

/** How the drafts stood when they were last read, by id. */
export type SeenDrafts = ReadonlyMap<string, ProductDraft["status"]>;
export const seenDrafts = (drafts: readonly ProductDraft[]): SeenDrafts => new Map(drafts.map((draft) => [draft.id, draft.status]));

/** In the order they are told: what needs the person first. */
const ORDER: readonly DraftNoticeKind[] = ["failed", "ready", "started"];

function kindOf(before: ProductDraft["status"] | undefined, draft: ProductDraft): DraftNoticeKind | null {
  if (before === draft.status) return null;
  if (draft.status === "done") return "ready";
  if (draft.status === "failed") return before === undefined ? null : "failed";
  // Asked again (a part redone) is the person's own doing; a new one is news.
  return before === undefined ? "started" : null;
}

/** The notices for the drafts as they are `now`, given how they stood `before`. Nothing the first time they are read (`before` null). */
export function draftNotices(before: SeenDrafts | null, now: readonly ProductDraft[]): DraftNotice[] {
  if (!before) return [];
  const byKind = new Map<DraftNoticeKind, ProductDraft[]>();
  for (const draft of now) {
    const kind = kindOf(before.get(draft.id), draft);
    if (kind) byKind.set(kind, [...(byKind.get(kind) ?? []), draft]);
  }
  return ORDER.flatMap((kind) => (byKind.has(kind) ? [{ kind, drafts: byKind.get(kind)! }] : []));
}

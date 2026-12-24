import { describe, expect, it } from "vitest";
import type { ProductDraft } from "../../shared/catalog.service";
import { draftNotices, seenDrafts } from "./draft-notice-rules";

const draft = (id: string, status: ProductDraft["status"]) => ({ id, status, words: `Product ${id}` }) as ProductDraft;
const kinds = (before: ProductDraft[] | null, now: ProductDraft[]) => draftNotices(before && seenDrafts(before), now).map((notice) => [notice.kind, notice.drafts.map((each) => each.id)]);

describe("notices about the Store manager's drafts", () => {
  it("says nothing the first time the drafts are read, and nothing when none moved", () => {
    expect(kinds(null, [draft("a", "done"), draft("b", "queued")])).toEqual([]);
    expect(kinds([draft("a", "working")], [draft("a", "working")])).toEqual([]);
  });

  it("tells a draft that started, one that is ready and one that failed; several of a kind as one", () => {
    const now = [draft("a", "done"), draft("b", "done"), draft("c", "failed"), draft("d", "queued"), draft("e", "working")];
    expect(kinds([draft("a", "working"), draft("b", "queued"), draft("c", "working")], now)).toEqual([["failed", ["c"]], ["ready", ["a", "b"]], ["started", ["d", "e"]]]);
  });

  it("leaves out a part asked again, and a failure that was already there; a draft made between two reads is ready", () => {
    expect(kinds([draft("a", "done"), draft("b", "failed")], [draft("a", "queued"), draft("b", "working")])).toEqual([]);
    expect(kinds([], [draft("old", "failed")])).toEqual([]);
    expect(kinds([], [draft("quick", "done")])).toEqual([["ready", ["quick"]]]);
    // Asked again, then ready again, is told again.
    expect(kinds([draft("a", "working")], [draft("a", "done")])).toEqual([["ready", ["a"]]]);
  });
});

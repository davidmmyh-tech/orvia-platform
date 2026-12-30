import { z } from "zod";
import type { ProposalKind } from "./proposal-kinds";
import { cardNote, readWork, standingOf, startedIds, startedWork, statusAfter, storedDropped, storedItems, storedResults, withReplaced, WORK_ITEMS_MAX, workPayload, writtenItems } from "./work-rules";

const kind = (name: string, extra: Partial<ProposalKind> = {}): ProposalKind => ({ kind: name, about: "", schema: z.object({ note: z.string().min(1) }), role: () => "designer", offered: async () => true, confirm: async () => ({ target: "page", id: null }), ...extra });
const pictures = kind("shots", {
  schema: z.object({ fileIds: z.array(z.string()).min(1) }),
  keepPictures: (payload, sent) => {
    const fileIds = (payload as { fileIds: string[] }).fileIds.filter((id) => sent.has(id));
    return fileIds.length > 0 ? { fileIds } : null;
  },
});
const offered = new Map([kind("page"), kind("campaign", { once: true }), pictures].map((each) => [each.kind, each]));
const sent = new Set(["f1"]);
const work = (items: unknown[]) => ({ kind: "work", payload: { items } });

/** docs/features/ai-and-chat.md, Proposals */
/** Only the items a work keeps. */
const keptItems = (...args: Parameters<typeof readWork>) => readWork(...args).items;

describe("the work a block holds", () => {
  it("is its items, each naming its kind beside its own keys; a block of one kind alone is one item", () => {
    expect(writtenItems(work([{ kind: "page", note: "a" }, { kind: "shots", fileIds: ["f1"] }]))).toEqual([{ kind: "page", payload: { note: "a" } }, { kind: "shots", payload: { fileIds: ["f1"] } }]);
    expect(writtenItems({ kind: "page", payload: { note: "a" } })).toEqual([{ kind: "page", payload: { note: "a" } }]);
    // The list alone, or one item alone, is what it plainly is.
    expect(writtenItems({ kind: "work", payload: [{ kind: "page", note: "a" }] })).toEqual([{ kind: "page", payload: { note: "a" } }]);
    expect(writtenItems({ kind: "work", payload: { kind: "page", note: "a" } })).toEqual([{ kind: "page", payload: { note: "a" } }]);
    // What names no kind is kept with none, so it is told as lost.
    expect(writtenItems(work(["page", { note: "no kind" }, null, { kind: 3 }])).map((item) => item.kind)).toEqual(["", "", "", ""]);
    expect(writtenItems({ kind: "work", payload: "x" })).toEqual([]);
    expect(writtenItems({ kind: "work", payload: { items: "x" } })).toEqual([]);
  });

  it("keeps the items their kinds read, in order, and drops alone one that does not pass", () => {
    const kept = keptItems([work([{ kind: "page", note: "a", more: 1 }, { kind: "poem", note: "b" }, { kind: "page", note: "" }, { kind: "shots", fileIds: ["f1", "other"] }])], offered, sent);
    // As the schema read it (a key it does not know is gone), with only the chat's pictures.
    expect(kept).toEqual([{ kind: "page", payload: { note: "a" } }, { kind: "shots", payload: { fileIds: ["f1"] } }]);
    expect(workPayload(kept)).toEqual({ items: [{ note: "a", kind: "page" }, { fileIds: ["f1"], kind: "shots" }] });
  });

  it("drops an item that cannot stand without its pictures: the work stands while one item is left, and is none with nothing left", () => {
    expect(keptItems([work([{ kind: "shots", fileIds: ["other"] }, { kind: "page", note: "a" }])], offered, sent)).toEqual([{ kind: "page", payload: { note: "a" } }]);
    expect(keptItems([work([{ kind: "shots", fileIds: ["other"] }])], offered, sent)).toEqual([]);
    expect(keptItems([work([])], offered, sent)).toEqual([]);
  });

  it("holds one campaign at most, and no more items than a work takes", () => {
    expect(keptItems([work([{ kind: "campaign", note: "one" }, { kind: "page", note: "a" }, { kind: "campaign", note: "two" }])], offered, sent).map((item) => item.payload.note)).toEqual(["one", "a"]);
    expect(keptItems([work(Array.from({ length: WORK_ITEMS_MAX + 3 }, () => ({ kind: "page", note: "a" })))], offered, sent)).toHaveLength(WORK_ITEMS_MAX);
  });

  it("reads what an answer wrote in several blocks as one work", () => {
    expect(keptItems([{ kind: "page", payload: { note: "a" } }, work([{ kind: "shots", fileIds: ["f1"] }])], offered, sent).map((item) => item.kind)).toEqual(["page", "shots"]);
  });
});

/** docs/features/ai-and-chat.md, When a card is outdated */
describe("where a proposal stands in its chat", () => {
  const proposedAt = new Date("2026-03-01T10:00:00Z");
  const before = new Date("2026-03-01T09:59:59Z");
  const after = new Date("2026-03-01T10:00:01Z");
  const quiet = { answering: false, lastSaid: before };
  const open = { status: "open" as const, replacedById: null, proposedAt };

  it("is current until something is said after it, held while that is answered, and then from before", () => {
    expect(standingOf(open, quiet)).toBe("current");
    expect(standingOf(open, { answering: false, lastSaid: null })).toBe("current");
    expect(standingOf(open, { answering: true, lastSaid: after })).toBe("held");
    expect(standingOf(open, { answering: false, lastSaid: after })).toBe("earlier");
  });

  it("the same for one that failed or partly started: what is left of it can still be confirmed", () => {
    for (const status of ["failed", "partial"] as const) expect([standingOf({ ...open, status }, quiet), standingOf({ ...open, status }, { answering: true, lastSaid: after })]).toEqual(["current", "held"]);
  });

  it("is outdated for good once a newer one took its place, and a decided one is never held or left behind", () => {
    for (const status of ["dismissed", "confirmed"] as const) {
      expect(standingOf({ ...open, status, replacedById: "newer" }, { answering: true, lastSaid: after })).toBe("replaced");
      expect(standingOf({ ...open, status }, { answering: true, lastSaid: after })).toBe("current");
    }
  });
});

/** Stage 12: nothing the model wrote goes without a word. */
describe("what of a work could not be read", () => {
  const lost = (...items: unknown[]) => readWork([work(items)], offered, sent).dropped;

  it("is told for each item: where, why as a word of ours, and what to do about it for the model", () => {
    expect(lost({ kind: "poem", note: "b" })).toEqual([{ part: "part", path: "items.0", code: "unknown_kind_poem", fix: expect.stringContaining('The kinds are "page", "campaign", "shots"') as string }]);
    expect(lost({ kind: "page", note: "a" }, { kind: "page", note: "" })).toEqual([{ part: "part", path: "items.1", code: "note=too_small", fix: expect.stringContaining("note: ") as string }]);
    expect(lost({ kind: "campaign", note: "one" }, { kind: "campaign", note: "two" })[0]).toMatchObject({ part: "part", path: "items.1", code: "more_than_one" });
    expect(lost(...Array.from({ length: WORK_ITEMS_MAX + 1 }, () => ({ kind: "page", note: "a" })))).toHaveLength(1);
    expect(lost({ kind: "shots", fileIds: ["other"] })).toMatchObject([{ part: "part", code: "not_read" }]);
    expect(lost({ note: "x" })).toMatchObject([{ code: "unknown_kind" }]);
    expect(lost()).toMatchObject([{ code: "no_items" }]);
    // A kind that is no plain word could be anything the model wrote: it is not logged.
    expect(lost({ kind: "A gift for Test Owner" })[0]!.code).toBe("unknown_kind");
    expect(lost({ kind: "page", note: "a" })).toEqual([]);
  });

  it("holds what a kind leaves out of an item that stands, and one loss alone for an item that does not", () => {
    const telling = kind("telling", { dropped: (_written, _sent, drop) => drop({ part: "scene", path: "scenes.1", code: "no_photo", fix: "a photo" }) });
    const kinds = new Map([[telling.kind, telling]]);
    expect(readWork([work([{ kind: "telling", note: "a" }])], kinds, sent)).toMatchObject({ items: [{ kind: "telling" }], dropped: [{ part: "scene", path: "items.0.scenes.1", code: "no_photo" }] });
    const gone = readWork([work([{ kind: "telling" }])], kinds, sent);
    expect(gone.items).toEqual([]);
    expect(gone.dropped).toMatchObject([{ part: "part", path: "items.0", code: "note=invalid_type,no_photo" }]);
    expect(gone.dropped[0]!.fix).toContain("scenes.1: a photo");
  });

  it("leaves out work that is made on its own from a work it is never part of, wherever it stands, and keeps it alone", () => {
    const model = kind("model", { apartFrom: (payload) => ((payload as { note: string }).note === "3d" ? ["campaign"] : []) });
    const kinds = new Map([...offered, [model.kind, model] as const]);
    const read = (...items: unknown[]) => readWork([work(items)], kinds, sent);
    for (const items of [[{ kind: "model", note: "3d" }, { kind: "campaign", note: "a" }], [{ kind: "campaign", note: "a" }, { kind: "model", note: "3d" }]]) {
      const { items: kept, dropped } = read(...items);
      expect(kept.map((item) => item.kind)).toEqual(["campaign"]);
      expect(dropped).toEqual([{ part: "apart", path: `items.${String(items.findIndex((item) => item.kind === "model"))}`, code: "made_apart", fix: expect.stringContaining('never in one block with "campaign"') as string }]);
    }
    expect(read({ kind: "model", note: "3d" }, { kind: "page", note: "a" })).toMatchObject({ items: [{ kind: "model" }, { kind: "page" }], dropped: [] });
    expect(read({ kind: "model", note: "shots" }, { kind: "campaign", note: "a" }).items).toHaveLength(2);
  });

  it("takes a role's name as its kind only when it can be nothing else", () => {
    const reel = kind("reel", { aliases: ["video"] });
    const holder = kind("campaign", { holds: ["social", "designer", "video"] });
    const kinds = new Map([holder, reel].map((each) => [each.kind, each]));
    expect(readWork([work([{ kind: "video", note: "a" }])], kinds, sent)).toEqual({ items: [{ kind: "reel", payload: { note: "a" } }], dropped: [] });
    expect(readWork([{ kind: "video", payload: { note: "a" } }], kinds, sent).items).toHaveLength(1);
    // Beside other roles' names it is a campaign's task: nothing is guessed, and the model is told where they go.
    const parts = readWork([work([{ kind: "social", note: "a" }, { kind: "video", note: "a" }])], kinds, sent);
    expect(parts.items).toEqual([]);
    expect(parts.dropped.map((each) => each.fix)).toEqual([expect.stringContaining('with "role": "social" in place of "kind"'), expect.stringContaining('with "role": "video" in place of "kind"')]);
  });

  it("is stored with the work as keys alone, and read back", () => {
    expect(workPayload([], ["part"])).toEqual({ items: [], dropped: ["part"] });
    expect(storedDropped("work", { items: [], dropped: ["put_on", "part", "other"] })).toEqual(["part", "put_on"]);
    expect(storedDropped("work", { items: [] })).toEqual([]);
    expect(storedDropped("campaign", { dropped: ["part"] })).toEqual([]);
  });
});

describe("a stored proposal", () => {
  it("is read back as its items; one stored under a kind of its own is a work of that one item", () => {
    expect(storedItems("work", { items: [{ kind: "page", note: "a" }] })).toEqual([{ kind: "page", payload: { note: "a" } }]);
    expect(storedItems("campaign", { goal: "Spring" })).toEqual([{ kind: "campaign", payload: { goal: "Spring" } }]);
  });

  it("says where each item stands, by its place", () => {
    const result = { items: [{ state: "started", target: "campaign", id: "c1" }, { state: "refused", errorCode: "credits_exhausted" }] };
    expect(storedResults({ result, errorCode: null, status: "partial" }, 3)).toEqual([{ state: "started", target: "campaign", id: "c1" }, { state: "refused", errorCode: "credits_exhausted" }, { state: "waiting" }]);
    expect(storedResults({ result: null, errorCode: null, status: "open" }, 2)).toEqual([{ state: "waiting" }, { state: "waiting" }]);
  });

  it("of one kind, kept before the work held items, reads what it made and why it was refused", () => {
    expect(storedResults({ result: { target: "page", id: "p1" }, errorCode: null, status: "confirmed" }, 1)).toEqual([{ state: "started", target: "page", id: "p1" }]);
    expect(storedResults({ result: null, errorCode: "store_not_set_up", status: "failed" }, 1)).toEqual([{ state: "refused", errorCode: "store_not_set_up" }]);
    expect(storedResults({ result: null, errorCode: null, status: "dismissed" }, 1)).toEqual([{ state: "waiting" }]);
  });

  it("is confirmed when every item started, partial when some did, failed when none did", () => {
    const started = { state: "started", target: "page", id: null } as const;
    const refused = { state: "refused", errorCode: "forbidden" } as const;
    expect(statusAfter([started, started])).toBe("confirmed");
    expect(statusAfter([started, refused])).toBe("partial");
    expect(statusAfter([refused, { state: "waiting" }])).toBe("failed");
  });
});

describe("what the Team chat is told of its card", () => {
  it("is what the card holds now, word for word, and to keep what is not asked to change", () => {
    const note = cardNote([{ kind: "campaign", payload: { goal: "Gifts", direction: "Always mention free gift wrapping." } }]);
    expect(note).toContain('{"items":[{"goal":"Gifts","direction":"Always mention free gift wrapping.","kind":"campaign"}]}');
    expect(note).toContain("keep every word of it that the person did not ask to change");
  });
});

describe("what a stored proposal started", () => {
  const many = { items: [{ state: "started", target: "product_drafts", id: "d1", ids: ["d1", "d2"] }, { state: "refused", errorCode: "failed" }, { state: "started", target: "site_fill", id: "f1" }] };

  it("is every id its items made, whatever shape it was kept in", () => {
    expect(startedWork(many).map(startedIds)).toEqual([["d1", "d2"], ["f1"]]);
    expect(startedWork({ target: "page", id: "p1" }).map(startedIds)).toEqual([["p1"]]);
    expect(startedWork({ target: "product_drafts", id: null }).map(startedIds)).toEqual([[]]);
    expect(startedWork(null)).toEqual([]);
  });

  it("goes on with the work that took its place, and only that work", () => {
    expect(withReplaced(many, "site_fill", "f1", "f2")).toEqual({ items: [many.items[0], many.items[1], { state: "started", target: "site_fill", id: "f2" }] });
    expect(withReplaced({ target: "site_fill", id: "f1" }, "site_fill", "f1", "f2")).toEqual({ target: "site_fill", id: "f2" });
    expect(withReplaced(many, "site_fill", "other", "f2")).toBeNull();
    expect(withReplaced(many, "page", "f1", "f2")).toBeNull();
  });
});

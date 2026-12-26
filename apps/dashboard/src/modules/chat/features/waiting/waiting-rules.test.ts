import { describe, expect, it } from "vitest";
import type { WaitingItem } from "../../shared/chat.service";
import { keepOpened, waitingRows } from "./waiting-rules";

const item = (kind: WaitingItem["kind"], id: string, extra: Partial<WaitingItem> = {}): WaitingItem => ({ kind, id, state: "review", role: "designer", title: `Work ${id}`, campaignId: null, campaignTitle: null, chatId: null, at: "2026-01-12T09:00:00.000Z", ...extra });
const k1 = { campaignId: "k1", campaignTitle: "Spring sale" };

/** ai-and-chat.md, What's waiting for me */
describe("waitingRows", () => {
  it("a campaign is one row however many drafts it has, counting what stopped apart; its page is its own", () => {
    const rows = waitingRows([item("task", "t1", k1), item("task", "t2"), item("task", "t3", { ...k1, state: "failed" }), item("page", "g1", { campaignId: "k1" }), item("task", "t4", { ...k1, state: "paused" })]);
    expect(rows.map(({ kind, id, title, review, stopped }) => ({ kind, id, title, review, stopped }))).toEqual([
      { kind: "campaign", id: "k1", title: "Spring sale", review: 1, stopped: 2 },
      { kind: "task", id: "t2", title: "Work t2", review: 1, stopped: 0 },
      { kind: "page", id: "g1", title: "Work g1", review: 1, stopped: 0 },
    ]);
  });

  it("a plan is its campaign's row", () => {
    expect(waitingRows([item("plan", "k1", { campaignTitle: "Spring sale" })])).toEqual([expect.objectContaining({ kind: "campaign", id: "k1", role: "chat", title: "Spring sale" })]);
  });
});

describe("keepOpened", () => {
  const rows = waitingRows([item("task", "a"), item("task", "b"), item("site_fill", "f1")]);

  it("keeps in its place what was opened and answered, and lets go of what was not", () => {
    const now = waitingRows([item("site_fill", "f1"), item("task", "c")]);
    expect(keepOpened(rows, now, new Set(["task:a"])).map((row) => [row.key, row.review])).toEqual([["task:a", 0], ["site_fill", 1], ["task:c", 1]]);
  });

  it("changes asked for on the store's proposal keep its one row, with the new run", () => {
    expect(keepOpened(rows, waitingRows([item("site_fill", "f2")]), new Set(["site_fill"]))).toEqual([expect.objectContaining({ key: "site_fill", id: "f2" })]);
  });
});

import { inOrder, type WaitingItem, waitingNote } from "./waiting-rules";

const item = (over: Partial<WaitingItem>): WaitingItem => ({ kind: "task", id: "t", state: "review", role: "designer", title: "", campaignId: null, campaignTitle: null, chatId: null, at: new Date("2026-12-26T10:00:00Z"), ...over });

/** docs/features/ai-and-chat.md, What's waiting for me */
describe("what waits for a person", () => {
  it("lists what can be answered first, then what stopped, the latest of each first", () => {
    const later = new Date("2026-12-26T12:00:00Z");
    const items = [item({ id: "paused", state: "paused", at: later }), item({ id: "failed", state: "failed" }), item({ id: "old" }), item({ id: "new", at: later })];
    expect(inOrder(items).map((each) => each.id)).toEqual(["new", "old", "failed", "paused"]);
  });

  it("is told to the model as a count by kind, and never by what it holds", () => {
    const told = waitingNote([item({ title: "Secret launch" }), item({}), item({ kind: "plan" }), item({ kind: "page" }), item({ state: "failed" }), item({ state: "paused" })]);
    expect(told).toContain("- 2 drafts of the team's work");
    expect(told).toContain("- 1 campaign plan\n");
    expect(told).toContain("- 1 store page to publish on its own page");
    expect(told).toContain("- 2 that stopped");
    expect(told).not.toContain("Secret launch");
  });

  it("says so when nothing waits, and stays short with every kind at its most", () => {
    expect(waitingNote([])).toMatch(/\nNothing\.$/);
    const all = (["task", "plan", "product_draft", "site_fill", "page"] as const).flatMap((kind) => Array.from({ length: 50 }, () => item({ kind }))).concat(item({ state: "failed" }));
    // Two characters a token, as every number of the chat's budget (chats.ts).
    expect(waitingNote(all).length / 2).toBeLessThan(300);
  });
});

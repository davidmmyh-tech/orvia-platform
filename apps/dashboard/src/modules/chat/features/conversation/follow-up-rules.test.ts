import { describe, expect, it } from "vitest";
import type { WaitingItem } from "../../shared/chat.service";
import { campaignsOf, followUp } from "./follow-up-rules";
import { putAside, suggestionName } from "./suggestion-rules";

const item = (more: Partial<WaitingItem>): WaitingItem => ({ kind: "task", id: "t1", state: "review", role: "designer", title: "", campaignId: null, campaignTitle: null, chatId: "c1", at: "2026-12-26T10:00:00.000Z", ...more });

describe("followUp", () => {
  it("counts only what this chat asked for, and leads to what is ready first", () => {
    const items = [item({ id: "other", chatId: "c2" }), item({ id: "stopped", state: "failed" }), item({ id: "ready" }), item({ id: "paused", state: "paused" })];
    expect(followUp(items, "c1", new Set())).toEqual({ review: 1, stopped: 2, work: "ready", changing: 0 });
    expect(followUp([item({ chatId: null })], null, new Set())).toEqual({ review: 0, stopped: 0, work: null, changing: 0 });
  });
  it("takes a campaign this chat started as its own, and leads to the campaign's one card", () => {
    const campaigns = campaignsOf([{ proposals: [{ items: [{ target: "campaign", targetIds: ["g1"] }] }] } as never], null);
    expect(followUp([item({ id: "t9", campaignId: "g1", chatId: "g1-chat" })], "c1", campaigns)).toEqual({ review: 1, stopped: 0, work: "g1", changing: 0 });
    expect(followUp([item({ kind: "page", id: "p1", campaignId: "g1", chatId: null })], "c1", campaigns).work).toBeNull();
  });
  it("leaves out what a newer card would take the place of: it is answered there first", () => {
    const holds = new Map([["old", { why: "changing" as const, by: "p2" }], ["ready", { why: "answering" as const }]]);
    expect(followUp([item({ id: "old" }), item({ id: "ready" })], "c1", new Set(), holds)).toEqual({ review: 1, stopped: 0, work: "ready", changing: 1 });
    expect(followUp([item({ id: "old" })], "c1", new Set(), holds)).toEqual({ review: 0, stopped: 0, work: null, changing: 1 });
  });
});

describe("suggestions", () => {
  it("names it in the person's language, or the one it has", () => {
    expect(suggestionName({ name: { en: "Tote", ar: "شنطة" } }, "ar")).toBe("شنطة");
    expect(suggestionName({ name: { en: "Tote", ar: "" } }, "ar")).toBe("Tote");
  });
  it("remembers what was put aside once, and not for ever", () => {
    expect(putAside(["a", "b"], "a")).toEqual(["b", "a"]);
    expect(putAside(Array.from({ length: 50 }, (_, n) => String(n)), "x")).toHaveLength(50);
  });
});

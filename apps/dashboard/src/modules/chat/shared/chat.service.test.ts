import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, sse } from "@/test/render";
import { streamReply } from "./chat.service";

/** ai-and-chat.md, Reading */
describe("streamReply", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("says what the Team chat reads before it writes, then hands each piece and the saved reply", async () => {
    const saved = { id: "m2", role: "assistant", content: "Your tote sells best.", status: "complete" };
    mockApi({ "POST /v1/workspaces/w1/chat/conversations/c1/reply": () => ({ status: 200, raw: sse(["reading", { reads: [{ reader: "products", about: "tote" }, { reader: "orders", about: null }] }], ["text", { text: "Your tote " }], ["text", { text: "sells best." }], ["preparing", { what: "work", kind: "campaign" }], ["done", saved]) }) });
    const said: string[] = [];
    const onReading = vi.fn();
    const onPreparing = vi.fn();
    const onOpen = vi.fn();
    const done = await streamReply("w1", "c1", { signal: new AbortController().signal, onText: (text) => said.push(text), onReading, onPreparing, onOpen });
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onPreparing).toHaveBeenCalledOnce();
    expect(onReading).toHaveBeenCalledWith([{ reader: "products", about: "tote" }, { reader: "orders", about: null }]);
    expect(said.join("")).toBe("Your tote sells best.");
    expect(done).toEqual(saved);
  });
});

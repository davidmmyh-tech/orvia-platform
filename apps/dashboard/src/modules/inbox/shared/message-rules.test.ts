import { describe, expect, it } from "vitest";
import { replyLinks, withStatus } from "./message-rules";

describe("replyLinks", () => {
  it("offers what the shopper left: an email, a call and WhatsApp for a phone", () => {
    expect(replyLinks({ email: "shopper-1@example.test", phone: "+201000000001" })).toEqual({ email: "mailto:shopper-1@example.test", call: "tel:+201000000001", whatsapp: "https://wa.me/201000000001" });
    expect(replyLinks({ email: "shopper-1@example.test", phone: null })).toEqual({ email: "mailto:shopper-1@example.test", call: null, whatsapp: null });
    expect(replyLinks({ email: null, phone: "+201000000001" }).email).toBeNull();
  });
});

describe("withStatus", () => {
  const message = (id: string, status: "new" | "read" | "done") => ({ id, status, kind: "question" as const, source: "contact" as const, body: "Hi", name: null, email: "shopper-1@example.test", phone: null, language: "en" as const, createdAt: "2026-12-22T10:00:00.000Z" });
  const list = { pages: [{ items: [message("m1", "new"), message("m2", "read")] }], pageParams: [undefined] };

  it("changes a message's status where it still belongs", () => {
    expect(withStatus(list, { messageId: "m1", status: "read" }, "open").pages[0]!.items.map((item) => item.status)).toEqual(["read", "read"]);
  });

  it("takes a message out of a list it no longer belongs in", () => {
    expect(withStatus(list, { messageId: "m1", status: "done" }, "open").pages[0]!.items.map((item) => item.id)).toEqual(["m2"]);
    const done = { pages: [{ items: [message("m3", "done")] }], pageParams: [undefined] };
    expect(withStatus(done, { messageId: "m3", status: "read" }, "done").pages[0]!.items).toEqual([]);
  });
});

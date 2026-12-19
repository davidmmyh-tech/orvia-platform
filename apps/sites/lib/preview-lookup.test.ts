import { describe, expect, it, vi } from "vitest";
import { lookupPreview } from "./preview-lookup";
import { UnknownHosts } from "./unknown-hosts";

const token = "a".repeat(43);
const STORE = { id: "store-1", language: "ar" as const, languages: ["ar" as const, "en" as const] };

describe("lookupPreview", () => {
  it("asks the API every time for a token that leads to a store: a reset link stops at once", async () => {
    const find = vi.fn(async (): Promise<typeof STORE | null> => STORE);
    const unknown = new UnknownHosts();
    expect(await lookupPreview(token, { find, unknown })).toEqual({ kind: "store", ...STORE });
    find.mockResolvedValueOnce(null);
    expect(await lookupPreview(token, { find, unknown })).toEqual({ kind: "unknown" });
    expect(find).toHaveBeenCalledTimes(2);
  });

  it("remembers a token no store has, so guessing it again asks nothing", async () => {
    const find = vi.fn(async () => null);
    const unknown = new UnknownHosts();
    expect(await lookupPreview(token, { find, unknown })).toEqual({ kind: "unknown" });
    expect(await lookupPreview(token, { find, unknown })).toEqual({ kind: "unknown" });
    expect(find).toHaveBeenCalledTimes(1);
  });

  it("says limited or down without remembering either", async () => {
    const unknown = new UnknownHosts();
    expect(await lookupPreview(token, { find: async () => "limited", unknown })).toEqual({ kind: "limited" });
    expect(await lookupPreview(token, { find: async () => Promise.reject(new Error("away")), unknown })).toEqual({ kind: "down" });
    expect(unknown.size).toBe(0);
  });
});

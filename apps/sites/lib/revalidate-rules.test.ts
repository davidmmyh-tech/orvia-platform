import { describe, expect, it } from "vitest";
import { readForget, REVALIDATE_SLUGS_MAX } from "./revalidate-rules";

const ID = "00000000-0000-4000-8000-0000000000a1";

describe("readForget", () => {
  it("reads a store and the slugs to forget, each once", () => {
    expect(readForget({ storeId: ID, slugs: ["test-store-1", "test-store-2", "test-store-1"] })).toEqual({ storeId: ID, slugs: ["test-store-1", "test-store-2"], hosts: [] });
    expect(readForget({ storeId: ID.toUpperCase(), slugs: [], hosts: ["www.example.com", "www.example.com"] })).toEqual({ storeId: ID, slugs: [], hosts: ["www.example.com"] });
  });

  it("refuses anything else: no id, a text that is no slug, too many", () => {
    for (const body of [null, "x", {}, { storeId: "test-store-1", slugs: [] }, { storeId: ID }, { storeId: ID, slugs: "test-store-1" }, { storeId: ID, slugs: ["Not A Slug"] }, { storeId: ID, slugs: [1] }, { storeId: ID, slugs: [], hosts: ["test-store-1"] }, { storeId: ID, slugs: [], hosts: "www.example.com" }]) {
      expect(readForget(body)).toBeNull();
    }
    const many = Array.from({ length: REVALIDATE_SLUGS_MAX + 1 }, (_, i) => `test-store-${String(i)}`);
    expect(readForget({ storeId: ID, slugs: many })).toBeNull();
  });
});

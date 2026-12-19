import { describe, expect, it } from "vitest";
import type { ProductProposal } from "../../shared/catalog.service";
import { entrySchema, toApproval, toAsk, wordsLine } from "./drafts.schema";

const proposal: ProductProposal = {
  title: { en: "Test bag", ar: "" },
  description: { en: "", ar: "" },
  slug: "test-bag",
  category: { id: null, name: { en: "Bags", ar: "" } },
  specs: [
    { specId: "s1", key: null, name: null, type: null, text: { en: "Leather", ar: "" }, number: null, choiceId: null },
    { specId: null, key: "new-1", name: { en: "Lining", ar: "" }, type: "text", text: { en: "Cotton", ar: "" }, number: null, choiceId: null },
  ],
  options: [],
  price: null,
  stock: null,
  pictures: [],
};

describe("drafts rules", () => {
  it("needs words or a picture for a new product, and neither for one that exists", () => {
    expect(entrySchema(false).safeParse({ words: "  ", fileIds: [] }).success).toBe(false);
    expect(entrySchema(false).safeParse({ words: "", fileIds: ["f1"] }).success).toBe(true);
    expect(entrySchema(true).safeParse({ words: "", fileIds: [] }).success).toBe(true);
    expect(entrySchema(false).safeParse({ words: "x".repeat(2001), fileIds: [] }).success).toBe(false);
  });

  it("sends each entry as its own ask", () => {
    expect(toAsk([{ words: " A test bag ", fileIds: [] }, { words: "", fileIds: ["f1"] }])).toEqual([
      { productId: undefined, words: "A test bag", fileIds: undefined },
      { productId: undefined, words: "", fileIds: ["f1"] },
    ]);
    expect(toAsk([{ words: "", fileIds: [] }], "p1")[0]?.productId).toBe("p1");
  });

  it("shortens words to one line", () => {
    expect(wordsLine("A test bag\nwith two sizes")).toBe("A test bag");
    expect(wordsLine("x".repeat(80))).toHaveLength(61);
    expect(wordsLine("  ")).toBe("");
  });

  it("leaves out only what the person unticked, and only what is new", () => {
    expect(toApproval(proposal, { category: false, specs: new Set() })).toEqual({ withoutNewCategory: undefined, withoutNewSpecs: [] });
    expect(toApproval(proposal, { category: true, specs: new Set(["new-1", "gone"]) })).toEqual({ withoutNewCategory: true, withoutNewSpecs: ["new-1"] });
    expect(toApproval({ ...proposal, category: { id: "c1", name: null } }, { category: true, specs: new Set() }).withoutNewCategory).toBeUndefined();
  });
});

import { PAGE_KIND_IDS, PAGE_KIND_SHAPE, PAGE_KINDS, PAGE_KINDS_NOTE, pageKindNote, pageKindOf } from "./page-kinds";
import { BRIEF_LINES, briefNote, PAGE_SECTIONS_MAX, readBrief } from "./task-brief-rules";

/** docs/features/sites/custom-pages.md, The kinds of page */
describe("the kinds of page", () => {
  it("reads one of ours however it is written, and nothing else", () => {
    expect(pageKindOf(" Offer ")).toBe("offer");
    for (const none of ["", "landing", "constructor", null, undefined, 1]) expect(pageKindOf(none)).toBeNull();
  });

  it("each opens and ends with a section that needs no fact, so leaving some out never leaves a page without a beginning or a way on", () => {
    for (const id of PAGE_KIND_IDS) {
      const sections: ReadonlyArray<{ says: string; needs?: string }> = PAGE_KINDS[id].sections;
      expect(sections.length).toBeLessThanOrEqual(PAGE_SECTIONS_MAX);
      expect(sections[0]!.needs).toBeUndefined();
      expect(sections.at(-1)!.needs).toBeUndefined();
    }
  });

  it("says its sections in order with the fact each needs, and that one with none is left out", () => {
    const note = pageKindNote("occasion");
    expect(note).toContain("4. The last day to order to have it in time. (only with: that day, given)");
    expect(note).toContain("never made up");
    expect(pageKindNote("occasion", true)).toContain("Bring the page as it is to these sections");
    for (const id of PAGE_KIND_IDS) expect(PAGE_KINDS_NOTE).toContain(PAGE_KINDS[id].fits);
  });

  it("is part of a page's brief: alone it is a brief, and the Team chat is told the kinds", () => {
    expect(readBrief("web", { page: { kind: "story" } }, { files: null })).toEqual({ page: { kind: "story", purpose: "", sections: [] } });
    expect(readBrief("web", { page: { kind: "viral", purpose: "Sell" } }, { files: null })).toEqual({ page: { purpose: "Sell", sections: [] } });
    // The kind is told by whoever writes the page, once.
    expect(briefNote("web", { page: { kind: "story", purpose: "", sections: [] } })).toBeNull();
    expect(BRIEF_LINES).toContain(PAGE_KIND_SHAPE);
  });
});

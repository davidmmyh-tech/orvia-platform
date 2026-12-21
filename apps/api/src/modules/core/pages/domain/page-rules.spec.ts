import type { PageNode } from "@orvistra/templates";
import { withPictures } from "./page-rules";

/** docs/features/sites/custom-pages.md */
describe("pictures put where they were waited for", () => {
  const img = (file: string): PageNode => ({ tag: "img", attrs: { file, alt: "x" } });
  const page: PageNode[] = [{ tag: "section", children: [{ tag: "div", children: [img("stand-1")] }, { tag: "div", children: ["Words", img("stand-2")] }, { tag: "div" }, img("own")] }];

  it("puts each made one in its place, and leaves the page's own", () => {
    expect(withPictures(page, new Map([["stand-1", "file-1"], ["stand-2", "file-2"]]))).toEqual([
      { tag: "section", children: [{ tag: "div", children: [img("file-1")] }, { tag: "div", children: ["Words", img("file-2")] }, { tag: "div" }, img("own")] },
    ]);
  });

  it("takes out one that was not made with what held nothing else, and nothing that was empty before", () => {
    expect(withPictures(page, new Map([["stand-1", null], ["stand-2", null]]))).toEqual([{ tag: "section", children: [{ tag: "div", children: ["Words"] }, { tag: "div" }, img("own")] }]);
  });
});

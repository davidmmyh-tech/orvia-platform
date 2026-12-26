import type { PageNode } from "@orvistra/templates";
import { filesIn, shownIn, videosIn, withPictures } from "./page-rules";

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

describe("the files a page shows", () => {
  const VIDEO = "22222222-2222-4222-8222-222222222222";
  const PHOTO = "11111111-1111-4111-8111-111111111111";
  const bodies = {
    en: { tree: [{ tag: "img", attrs: { file: PHOTO, alt: "" } }, { block: "video", file: VIDEO }, { block: "video", host: "youtube", video: "abcDEF12345" }] as PageNode[], css: "" },
    ar: { tree: [{ tag: "div", children: [{ block: "video", file: VIDEO }] }] as PageNode[], css: "" },
  };

  it("are its pictures and, apart from them, the workspace's videos its blocks name: another host's video is no file", () => {
    expect(filesIn(bodies)).toEqual([PHOTO]);
    expect(videosIn(bodies)).toEqual([VIDEO]);
    expect(shownIn(bodies)).toEqual([PHOTO, VIDEO]);
    expect(shownIn({})).toEqual([]);
  });
});

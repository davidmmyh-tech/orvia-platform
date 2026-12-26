import { describe, expect, it } from "vitest";
import { isFileVideo, pageBlockKey, pageBlockSchema, type PageNode, picturesInPage, videosInPage } from "./page-tree.ts";

const FILE = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

/** docs/features/sites/custom-pages.md, "Live blocks" */
describe("a custom page's video block", () => {
  it("is another host's video by its id there, as it always was, or one of the workspace's own by its file", () => {
    const embed = pageBlockSchema.parse({ block: "video", host: "youtube", video: "abcDEF12345" });
    const own = pageBlockSchema.parse({ block: "video", file: FILE });
    expect(embed).toEqual({ block: "video", host: "youtube", video: "abcDEF12345" });
    expect(own).toEqual({ block: "video", file: FILE });
    expect(embed.block === "video" && isFileVideo(embed)).toBe(false);
    expect(own.block === "video" && isFileVideo(own)).toBe(true);
    expect(pageBlockKey(own)).toBe(`video:${FILE}`);
    expect(pageBlockKey(embed)).toBe("video:youtube:abcDEF12345");
  });

  it("is never both, never an address, and never a host the store cannot play", () => {
    for (const bad of [
      { block: "video" },
      { block: "video", file: "https://example.test/video.mp4" },
      { block: "video", file: FILE, host: "youtube", video: "abcDEF12345" },
      { block: "video", host: "example", video: "abcDEF12345" },
      { block: "video", host: "youtube", video: "../../x" },
    ])
      expect(pageBlockSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it("names the files a page shows: its pictures apart from its videos", () => {
    const tree: PageNode[] = [
      { tag: "section", children: [{ tag: "img", attrs: { file: OTHER, alt: "" } }, { block: "video", file: FILE }, { block: "video", file: FILE }] },
      { block: "video", host: "vimeo", video: "123456789" },
      { block: "product", product: OTHER },
    ];
    expect(videosInPage(tree)).toEqual([FILE]);
    expect(picturesInPage(tree)).toEqual([OTHER]);
  });
});

import { pictureForPost, ROLES, splitPictures } from "@/modules/core/team/team.module";
import { pictureErrorOf, pictureSize, picturesRequest, picturesSystemTurn } from "./drawn-picture-rules";

/** docs/features/sites/fill.md, docs/features/sites/custom-pages.md */
describe("the Designer's pictures for a store", () => {
  it("asks for one picture a place, numbered, in the shape every set of pictures is read in", () => {
    const places = [{ note: "The opening picture" }, { note: "The workshop" }];
    expect(picturesSystemTurn("[Brief]\nHandmade leather bags").content).toBe(`${ROLES.designer.instructions}\n\n[Brief]\nHandmade leather bags`);
    const { content } = picturesRequest({ places, note: "Warm light" });
    expect(content.startsWith("[What the person asked for]\nWarm light")).toBe(true);
    expect(content).toContain("No words on any picture");
    // The places are listed as the answer is written: a picture for each, found by its place's number.
    const read = splitPictures(content);
    expect(read).toHaveLength(2);
    expect(pictureForPost(read, 2)!.prompt).toContain("The workshop");
    expect(pictureForPost(read, 3)).toBeNull();
  });

  it("makes a picture in its place's shape, the longest side fixed", () => {
    expect(pictureSize([4, 3])).toEqual({ width: 1024, height: 768 });
    expect(pictureSize([3, 4])).toEqual({ width: 768, height: 1024 });
    expect(pictureSize([1, 1])).toEqual({ width: 1024, height: 1024 });
    expect(pictureSize([16, 9])).toEqual({ width: 1024, height: 576 });
    expect(pictureSize([100, 1])).toEqual({ width: 1024, height: 64 });
  });

  it("names a refusal it knows, and anything else as failed", () => {
    for (const code of ["ai_media_closed", "credits_exhausted", "storage_full"]) expect(pictureErrorOf(code)).toBe(code);
    expect(pictureErrorOf("internal_error")).toBe("failed");
    expect(pictureErrorOf(null)).toBe("failed");
  });
});

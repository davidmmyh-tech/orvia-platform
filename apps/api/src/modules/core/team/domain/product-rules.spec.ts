import { splitPictures } from "./design-rules";
import { PLAN_MAKERS } from "./plan-rules";
import { conceptPrompt, photoLimits, PRODUCT_PHOTOS_MAX, productAskProblem, SHOTS_NOTE } from "./product-rules";
import { ROLE_IDS, ROLES } from "./roles";

/** docs/features/team-roles.md, The Product designer */
describe("the Product designer's rules", () => {
  it("is on the team and is never given a plan's work", () => {
    expect(ROLE_IDS).toContain("product");
    expect(ROLES.product).toMatchObject({ output: "media", abilities: ["direct_work", "talk"] });
    expect(PLAN_MAKERS).not.toContain("product");
  });

  it("shots need photos and the setting; a 3D model needs photos, or the product described", () => {
    expect(productAskProblem("shots", "On a shelf", 1)).toBeNull();
    expect(productAskProblem("shots", "  ", 1)).toEqual({ field: "note", rule: "isNotEmpty" });
    expect(productAskProblem("shots", "On a shelf", 0)).toEqual({ field: "fileIds", rule: "isNotEmpty" });
    expect(productAskProblem("model3d", "", 2)).toBeNull();
    expect(productAskProblem("model3d", "A glass jar", 0)).toBeNull();
    expect(productAskProblem("model3d", "", 0)).toEqual({ field: "note", rule: "isNotEmpty" });
    expect(productAskProblem("model3d", "", PRODUCT_PHOTOS_MAX + 1)).toEqual({ field: "fileIds", rule: "arrayMaxSize" });
  });

  it("offers as many photos as the model takes, six at most, and recommends four", () => {
    expect(photoLimits(8)).toEqual({ maxPhotos: 6, recommendedPhotos: 4 });
    expect(photoLimits(4)).toEqual({ maxPhotos: 4, recommendedPhotos: 4 });
    expect(photoLimits(1)).toEqual({ maxPhotos: 1, recommendedPhotos: 1 });
    expect(photoLimits(0)).toEqual({ maxPhotos: 0, recommendedPhotos: 0 });
  });

  it("draws a described product alone on a plain ground, for a 3D model to read", () => {
    const prompt = conceptPrompt("  A round glass candle jar with a cork lid ");
    expect(prompt.startsWith("A round glass candle jar with a cork lid\n")).toBe(true);
    expect(prompt).toContain("plain white background");
  });

  it("asks for shots in the shape a set of pictures is read from", () => {
    expect(ROLES.product.instructions).toContain(SHOTS_NOTE);
    expect(splitPictures("A note.\n### Picture: | wide\nThe product from the photo, unchanged, on a counter.\n### Picture: | tall\nThe same, from above.")).toEqual([
      { forPosts: [], format: "wide", prompt: "The product from the photo, unchanged, on a counter." },
      { forPosts: [], format: "tall", prompt: "The same, from above." },
    ]);
  });
});

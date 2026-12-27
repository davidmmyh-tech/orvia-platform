import { PLAN_MAKERS } from "./plan-rules";
import { conceptPrompt, photoLimits, PRODUCT_PHOTOS_MAX, PRODUCT_PICTURE_OPENING, PRODUCT_SHOTS_MAX, productAskProblem, productPicturePrompt, SHOTS_NOTE, shotsOf, soldAs } from "./product-rules";
import { instructionsOf, makerOf, ROLE_IDS, ROLES } from "./roles";

/** docs/features/team-roles.md, Product shots and 3D models */
describe("what is made from a product's photos", () => {
  it("the Product designer is on the team and is never given a plan's work", () => {
    expect(ROLE_IDS).toContain("product");
    expect(ROLES.product).toMatchObject({ output: "media", abilities: ["direct_work"] });
    expect(PLAN_MAKERS).not.toContain("product");
  });

  it("every picture is the Designer's, product shots included; the Product designer makes only a 3D model", () => {
    expect(makerOf("shots")).toBe("designer");
    expect(makerOf("model3d")).toBe("product");
    expect(ROLES.product.instructions).toContain("a 3D model of a product");
    expect(ROLES.product.instructions).toContain("You make no pictures");
    expect(ROLES.product.instructions).not.toContain(SHOTS_NOTE);
    // For shots the Designer is told the shots' rules, not a campaign's pictures'; for anything else, its own.
    expect(instructionsOf("designer", "shots")).toContain("You are the Designer");
    expect(instructionsOf("designer", "shots")).toContain("The photos are the reference for every shot");
    expect(instructionsOf("designer", "shots")).not.toContain("posts <numbers>");
    expect(instructionsOf("designer")).toBe(ROLES.designer.instructions);
    expect(instructionsOf("designer", "model3d")).toBe(ROLES.designer.instructions);
  });

  it("shots need a photo and the setting; a 3D model needs a photo: a product is never drawn from words", () => {
    expect(productAskProblem("shots", "On a shelf", 1)).toBeNull();
    expect(productAskProblem("shots", "  ", 1)).toEqual({ field: "note", rule: "isNotEmpty" });
    // No photo: refused, however well the note describes the product.
    expect(productAskProblem("shots", "A glass jar of honey, on a shelf", 0)).toEqual({ field: "fileIds", rule: "isNotEmpty" });
    expect(productAskProblem("shots", "", 0)).toEqual({ field: "fileIds", rule: "isNotEmpty" });
    expect(productAskProblem("model3d", "", 2)).toBeNull();
    expect(productAskProblem("model3d", "A glass jar", 0)).toEqual({ field: "fileIds", rule: "isNotEmpty" });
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
    expect(instructionsOf("designer", "shots")).toContain(SHOTS_NOTE);
    expect(shotsOf("A note.\n### Picture: | square | On a counter\nThe product from the photo, unchanged, on a counter.\n### Picture: | square\nThe same, from above.")).toEqual([
      { forPosts: [], format: "square", title: "On a counter", prompt: "The product from the photo, unchanged, on a counter." },
      { forPosts: [], format: "square", prompt: "The same, from above." },
    ]);
    expect(shotsOf("The photo shows a can, not the bottle asked for.")).toEqual([]);
    expect(shotsOf("### Picture: | square\nA shot.\n".repeat(PRODUCT_SHOTS_MAX + 1))).toHaveLength(PRODUCT_SHOTS_MAX);
  });

  it("makes every shot square: the Designer is told so, and another shape it writes is not drawn", () => {
    expect(SHOTS_NOTE).toContain("### Picture: | square | <title>");
    expect(SHOTS_NOTE).toContain("Every shot is square, always");
    expect(shotsOf("### Picture: | wide | On a shelf\nOne.\n### Picture: | tall\nTwo.").map((shot) => shot.format)).toEqual(["square", "square"]);
  });
});

describe("where product shots start from", () => {
  it("reads how the product is sold from the Product block, and nothing when there is none", () => {
    expect(soldAs("### Product:\nNine of the product from the photo,\nin three rows.\n\n### Picture: | square\nOn a table.")).toBe("Nine of the product from the photo, in three rows.");
    expect(soldAs("### Product: One jar of honey.\n### Picture: | square\nOn a table.")).toBe("One jar of honey.");
    expect(soldAs("### Picture: | square\nThe product from the photo, on a table.")).toBe("");
  });

  it("asks for the product alone, from a photo or from words", () => {
    const fromPhoto = productPicturePrompt("Nine of it as one pack.", true);
    expect(fromPhoto.startsWith(`${PRODUCT_PICTURE_OPENING} Nine of it as one pack.`)).toBe(true);
    expect(fromPhoto).toContain("the product in the photo, exactly as it is");
    const fromWords = productPicturePrompt("A glass jar of honey.", false);
    expect(fromWords.startsWith(PRODUCT_PICTURE_OPENING)).toBe(true);
    expect(fromWords).not.toContain("in the photo");
  });
});

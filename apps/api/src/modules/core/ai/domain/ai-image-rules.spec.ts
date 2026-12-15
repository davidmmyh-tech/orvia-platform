import { AI_IMAGE_SIDES, aiImageSize, estimateImageTokens } from "./ai-image-rules";

describe("pictures a text model reads", () => {
  it("brings the longest side down to the limit and keeps the shape", () => {
    expect(aiImageSize(3_136, 1_568, "high")).toEqual({ width: 1_568, height: 784 });
    expect(aiImageSize(1_000, 4_000, "high")).toEqual({ width: 392, height: 1_568 });
    expect(aiImageSize(4_096, 2_048)).toEqual({ width: 1_024, height: 512 });
  });

  it("never makes a small picture larger", () => {
    expect(aiImageSize(512, 256)).toEqual({ width: 512, height: 256 });
    expect(aiImageSize(1, 1)).toEqual({ width: 1, height: 1 });
  });

  it("estimates a picture's tokens from its pixels, rounded up", () => {
    expect(estimateImageTokens(750, 1)).toBe(1);
    expect(estimateImageTokens(751, 1)).toBe(2);
    expect(estimateImageTokens(1_568, 1_568)).toBe(3_279);
  });

  it("the standard size costs under half of the high one", () => {
    const tokens = (detail: "standard" | "high") => {
      const size = aiImageSize(4_000, 4_000, detail);
      return estimateImageTokens(size.width, size.height);
    };
    expect(AI_IMAGE_SIDES.standard).toBeLessThan(AI_IMAGE_SIDES.high);
    expect(tokens("standard")).toBe(1_399);
    expect(tokens("standard") * 2).toBeLessThan(tokens("high"));
  });
});

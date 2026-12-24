import { groundToAlpha, LOGO_PROMPTS } from "./logo-redraw-rules";

const pixels = (...rgba: number[][]) => Buffer.from(rgba.flat());

describe("the Designer's redraw of a logo", () => {
  it("asks for the same logo, changed in nothing but its sharpness and its ground", () => {
    expect(LOGO_PROMPTS.main).toContain("change nothing of the design");
    expect(LOGO_PROMPTS.main).toContain("pure white background");
    expect(LOGO_PROMPTS.dark).toContain("change nothing of the design");
    expect(LOGO_PROMPTS.dark).toContain("pure black background");
  });

  it("takes a white ground out: white goes, a colour stays whole, and a soft edge keeps its colour", () => {
    const data = pixels([255, 255, 255, 255], [0, 0, 255, 255], [128, 128, 255, 255], [0, 0, 0, 255]);
    const seen = groundToAlpha(data, "white");
    expect([...data.subarray(0, 4)].at(3)).toBe(0);
    expect([...data.subarray(4, 8)]).toEqual([0, 0, 255, 255]);
    // Half blue over white reads back as blue, half see-through: no pale halo on another background.
    expect([...data.subarray(8, 12)]).toEqual([0, 0, 255, 127]);
    expect([...data.subarray(12, 16)]).toEqual([0, 0, 0, 255]);
    expect(seen).toBeCloseTo((255 + 127 + 255) / (4 * 255), 5);
  });

  it("takes a black ground out: black goes, white stays whole, and a dim colour becomes the colour, see-through", () => {
    const data = pixels([0, 0, 0, 255], [255, 255, 255, 255], [100, 50, 0, 255]);
    groundToAlpha(data, "black");
    expect(data[3]).toBe(0);
    expect([...data.subarray(4, 8)]).toEqual([255, 255, 255, 255]);
    expect([...data.subarray(8, 12)]).toEqual([255, 128, 0, 100]);
  });

  it("says when nothing but ground was drawn, and keeps what was already see-through so", () => {
    expect(groundToAlpha(pixels([255, 255, 255, 255], [255, 255, 255, 255]), "white")).toBe(0);
    const data = pixels([0, 0, 255, 100]);
    groundToAlpha(data, "white");
    expect(data[3]).toBe(100);
    expect(groundToAlpha(Buffer.alloc(0), "white")).toBe(0);
  });
});

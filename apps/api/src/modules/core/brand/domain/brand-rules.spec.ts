import { brandReady, cleanText, colorsForBrief, FONT_CHOICES, logoPalette, normalizeHex } from "./brand-rules";

describe("brand rules", () => {
  it("reads a hex colour with or without #, short or long, and stores it one way", () => {
    expect(normalizeHex("#1a2b3c")).toBe("#1A2B3C");
    expect(normalizeHex("1A2B3C")).toBe("#1A2B3C");
    expect(normalizeHex(" #abc ")).toBe("#AABBCC");
    expect(normalizeHex("fff")).toBe("#FFFFFF");
  });

  it.each(["", "#12", "#12345", "#1234567", "red", "#GGGGGG", "rgb(1,2,3)", "#12 34 56", "javascript:alert(1)"])("refuses %j as a colour", (value) => {
    expect(normalizeHex(value)).toBeNull();
  });

  it("keeps a name on one line, and reads an empty one as none", () => {
    expect(cleanText("  Deep \n navy  ")).toBe("Deep navy");
    expect(cleanText("   ")).toBeNull();
    expect(cleanText(null)).toBeNull();
    expect(cleanText(undefined)).toBeNull();
  });

  it("gives the brief only the colours with a role, in role order", () => {
    const colors = [
      { hex: "#000001", name: "Spare", role: null },
      { hex: "#000002", name: null, role: "text" as const },
      { hex: "#000003", name: "Second accent", role: "accent" as const },
      { hex: "#000004", name: "Navy", role: "main" as const },
      { hex: "#000005", name: "First accent", role: "accent" as const },
    ];
    expect(colorsForBrief(colors).map((color) => color.hex)).toEqual(["#000004", "#000003", "#000005", "#000002"]);
    expect(colorsForBrief([{ hex: "#000001", name: null, role: null }])).toEqual([]);
  });

  it("offers each font once, in alphabetical order", () => {
    expect(new Set(FONT_CHOICES).size).toBe(FONT_CHOICES.length);
    expect([...FONT_CHOICES]).toEqual([...FONT_CHOICES].sort((a, b) => a.localeCompare(b)));
  });
});

describe("brandReady", () => {
  it("needs a main logo and a main colour", () => {
    expect(brandReady({ hasMainLogo: true, colors: [{ role: "main" }] })).toBe(true);
    expect(brandReady({ hasMainLogo: false, colors: [{ role: "main" }] })).toBe(false);
    expect(brandReady({ hasMainLogo: true, colors: [{ role: "accent" }, { role: null }] })).toBe(false);
  });
});

describe("logoPalette", () => {
  /** A logo of `parts`: each a colour and how many pixels of it. */
  const pixels = (...parts: Array<[r: number, g: number, b: number, a: number, count: number]>) =>
    new Uint8Array(parts.flatMap(([r, g, b, a, count]) => Array.from({ length: count }, () => [r, g, b, a]).flat()));

  it("takes the commonest colour as the main one and the commonest clearly apart as the accent, ignoring the background", () => {
    const logo = pixels([255, 255, 255, 255, 3000], [0, 0, 0, 0, 500], [32, 64, 176, 255, 600], [36, 70, 180, 255, 100], [245, 158, 11, 255, 200]);
    // The two blues are one shade, read as their average.
    expect(logoPalette(logo)).toEqual({ main: "#2141B1", accent: "#F59E0B" });
  });

  it("gives no accent for a shade too close to the main one, and ignores specks", () => {
    expect(logoPalette(pixels([30, 64, 175, 255, 900], [40, 80, 190, 255, 300], [220, 38, 38, 255, 5]))).toMatchObject({ accent: null });
  });

  it("reads a logo with no colour as its darkest common shade, and an empty one as nothing", () => {
    expect(logoPalette(pixels([255, 255, 255, 255, 2000], [17, 17, 17, 255, 400]))).toEqual({ main: "#111111", accent: null });
    expect(logoPalette(pixels([0, 0, 0, 0, 100]))).toEqual({ main: null, accent: null });
  });
});

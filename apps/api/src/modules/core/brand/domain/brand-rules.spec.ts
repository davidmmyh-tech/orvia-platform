import { cleanText, colorsForBrief, FONT_CHOICES, normalizeHex } from "./brand-rules";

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

import { describe, expect, it } from "vitest";
import { contrast, hexToHsv, hsvToHex, isHex, readableOn } from "./color";

describe("colour maths", () => {
  it("knows a six-digit hex colour", () => {
    expect(isHex("#1A2B3C")).toBe(true);
    expect(isHex("#abc")).toBe(false);
    expect(isHex("navy")).toBe(false);
    expect(isHex(null)).toBe(false);
  });

  it("reads hue, saturation and brightness from a hex colour, and writes it back", () => {
    expect(hexToHsv("#FF0000")).toEqual({ h: 0, s: 100, v: 100 });
    expect(hexToHsv("#00FF00")).toEqual({ h: 120, s: 100, v: 100 });
    expect(hexToHsv("#0000FF")).toEqual({ h: 240, s: 100, v: 100 });
    expect(hexToHsv("#000000")).toEqual({ h: 0, s: 0, v: 0 });
    expect(hexToHsv("#FFFFFF")).toEqual({ h: 0, s: 0, v: 100 });
    expect(hsvToHex({ h: 0, s: 100, v: 100 })).toBe("#FF0000");
    expect(hsvToHex({ h: 240, s: 100, v: 50 })).toBe("#000080");
    expect(hsvToHex({ h: 360, s: 100, v: 100 })).toBe("#FF0000");
    expect(hsvToHex({ h: 200, s: 0, v: 100 })).toBe("#FFFFFF");
  });

  it("comes back to the same colour within a step", () => {
    for (const hex of ["#1A2B3C", "#2F5BFF", "#C0FFEE", "#808080"]) {
      const back = hsvToHex(hexToHsv(hex));
      for (const at of [1, 3, 5]) expect(Math.abs(parseInt(back.slice(at, at + 2), 16) - parseInt(hex.slice(at, at + 2), 16))).toBeLessThanOrEqual(3);
    }
  });

  it("measures contrast, and picks black or white to write on a colour", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21);
    expect(contrast("#FFFFFF", "#FFFFFF")).toBeCloseTo(1);
    expect(readableOn("#1A2B3C")).toBe("#FFFFFF");
    expect(readableOn("#FFE066")).toBe("#000000");
  });
});

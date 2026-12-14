import { describe, expect, it } from "vitest";
import type { WorkspaceFile } from "../../shared/brand.service";
import { fitsInSpace } from "../../shared/upload-rules";
import {
  colorSchema,
  colorTitle,
  colorValues,
  fontsSchema,
  fontsValues,
  NONE,
  normalizeHex,
  OTHER_FONT,
  photoValues,
  toColorBody,
  toFontsBody,
  toPhotoBody,
} from "./brand.schema";

const CHOICES = ["Cairo", "Tajawal"];

describe("colours", () => {
  it("reads a hex code with or without #, short or long", () => {
    expect(normalizeHex("#1a2b3c")).toBe("#1A2B3C");
    expect(normalizeHex(" 1A2B3C ")).toBe("#1A2B3C");
    expect(normalizeHex("#abc")).toBe("#AABBCC");
    for (const value of ["", "red", "#12345", "#GGGGGG", "#1234567"]) expect(normalizeHex(value)).toBeNull();
  });

  it("asks for a hex code, and says so when it is not one", () => {
    const errors = (hex: string) =>
      colorSchema.safeParse({ hex, name: "", role: NONE }).error?.issues.map((issue) => issue.message);
    expect(errors("")).toContain("validation.required");
    expect(errors("navy")).toEqual(["brand.color.hex.error"]);
    expect(errors("#1a2b3c")).toBeUndefined();
    expect(colorSchema.safeParse({ hex: "#000", name: "x".repeat(41), role: NONE }).success).toBe(false);
    expect(colorSchema.safeParse({ hex: "#000", name: "", role: "primary" }).success).toBe(false);
  });

  it("sends the hex one way, and no name or role as none", () => {
    expect(toColorBody({ hex: "1a2b3c", name: " Deep navy ", role: "main" })).toEqual({ hex: "#1A2B3C", name: "Deep navy", role: "main" });
    expect(toColorBody({ hex: "#abc", name: "  ", role: NONE })).toEqual({ hex: "#AABBCC", name: null, role: null });
  });

  it("starts a form from a saved colour, or empty", () => {
    expect(colorValues()).toEqual({ hex: "", name: "", role: NONE });
    expect(colorValues({ id: "c1", hex: "#1A2B3C", name: null, role: "accent" })).toEqual({ hex: "#1A2B3C", name: "", role: "accent" });
    expect(colorTitle({ hex: "#1A2B3C", name: null })).toBe("#1A2B3C");
    expect(colorTitle({ hex: "#1A2B3C", name: "Deep navy" })).toBe("Deep navy");
  });
});

describe("fonts", () => {
  it("opens a saved font as its choice, or as another font with its name", () => {
    expect(fontsValues({ heading: "Cairo", body: null }, CHOICES)).toEqual({ heading: "Cairo", headingOther: "", body: NONE, bodyOther: "" });
    expect(fontsValues({ heading: "My Own Font", body: "Tajawal" }, CHOICES)).toEqual({
      heading: OTHER_FONT,
      headingOther: "My Own Font",
      body: "Tajawal",
      bodyOther: "",
    });
  });

  it("sends the font's name, whichever way it was chosen", () => {
    expect(toFontsBody({ heading: "Cairo", headingOther: "left over", body: NONE, bodyOther: "left over" })).toEqual({ heading: "Cairo", body: null });
    expect(toFontsBody({ heading: OTHER_FONT, headingOther: " My Own Font ", body: "Tajawal", bodyOther: "" })).toEqual({
      heading: "My Own Font",
      body: "Tajawal",
    });
  });

  it("another font needs its name", () => {
    const result = fontsSchema.safeParse({ heading: OTHER_FONT, headingOther: "  ", body: NONE, bodyOther: "" });
    expect(result.error?.issues.map((issue) => [issue.path.join("."), issue.message])).toEqual([["headingOther", "validation.required"]]);
    expect(fontsSchema.safeParse({ heading: NONE, headingOther: "", body: OTHER_FONT, bodyOther: "Rubik" }).success).toBe(true);
    expect(fontsSchema.safeParse({ heading: OTHER_FONT, headingOther: "x".repeat(61), body: NONE, bodyOther: "" }).success).toBe(false);
  });
});

describe("photos", () => {
  const photo = (extra: Partial<WorkspaceFile>) => ({ photoLabel: null, productId: null, ...extra }) as WorkspaceFile;

  it("opens a photo with its label and product; a product removed since reads as none", () => {
    expect(photoValues(photo({ photoLabel: "team", productId: "p1" }), ["p1"])).toEqual({ label: "team", productId: "p1" });
    expect(photoValues(photo({ productId: "gone" }), ["p1"])).toEqual({ label: NONE, productId: NONE });
  });

  it("sends none as null", () => {
    expect(toPhotoBody({ label: NONE, productId: NONE })).toEqual({ label: null, productId: null });
    expect(toPhotoBody({ label: "product", productId: "p1" })).toEqual({ label: "product", productId: "p1" });
  });
});

describe("fitsInSpace", () => {
  it("adds the files up against the space left; no limit takes anything", () => {
    expect(fitsInSpace([{ size: 600 }, { size: 400 }], 1_000)).toBe(true);
    expect(fitsInSpace([{ size: 600 }, { size: 401 }], 1_000)).toBe(false);
    expect(fitsInSpace([{ size: 1 }], 0)).toBe(false);
    expect(fitsInSpace([{ size: 10 ** 12 }], null)).toBe(true);
  });
});

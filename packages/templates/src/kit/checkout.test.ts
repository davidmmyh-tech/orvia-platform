import { describe, expect, it } from "vitest";
import { OTHER_AREA, phoneOf, placesOf, readAddress, shopperSchema } from "./checkout.ts";
import { EGYPT_GOVERNORATES } from "./places-eg.ts";

describe("phoneOf", () => {
  it("takes an Egyptian mobile written any usual way", () => {
    for (const text of ["01012345678", "+201012345678", "00201012345678", "201012345678", "010 1234 5678", "٠١٠١٢٣٤٥٦٧٨", "(010)-1234-5678"]) expect(phoneOf("EG", text)).toBe("+201012345678");
  });
  it("refuses what is not an Egyptian mobile in Egypt", () => {
    for (const text of ["0221234567", "01312345678", "0101234567", "+441234567890", ""]) expect(phoneOf("EG", text)).toBeNull();
  });
  it("takes an international number elsewhere", () => {
    expect(phoneOf("SA", "+966 50 123 4567")).toBe("+966501234567");
    expect(phoneOf("SA", "00966501234567")).toBe("+966501234567");
    expect(phoneOf("SA", "0501234567")).toBeNull();
    expect(phoneOf("SA", "+0123456789")).toBeNull();
  });
});

describe("the places of Egypt", () => {
  it("are the 27 governorates, each key once, each name in both languages", () => {
    expect(EGYPT_GOVERNORATES).toHaveLength(27);
    const keys = EGYPT_GOVERNORATES.flatMap((place) => [place.key, ...place.areas.map((area) => area.key)]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain(OTHER_AREA);
    for (const place of EGYPT_GOVERNORATES.flatMap((g) => [g, ...g.areas])) {
      expect(place.name.en.trim()).not.toBe("");
      expect(place.name.ar.trim()).not.toBe("");
    }
    expect(placesOf("EG")).toBe(EGYPT_GOVERNORATES);
    expect(placesOf("SA")).toBeNull();
  });
});

describe("readAddress", () => {
  const cairo = EGYPT_GOVERNORATES.find((place) => place.key === "CAI")!;
  const area = cairo.areas[0]!;
  it("copies a listed place's names", () => {
    expect(readAddress("EG", { governorate: "CAI", area: area.key, line: " 5 Test Street " })).toEqual({ address: { governorate: { key: "CAI", name: cairo.name }, area, city: null, line: "5 Test Street" } });
  });
  it("takes an area the list does not have, typed", () => {
    expect(readAddress("EG", { governorate: "CAI", area: OTHER_AREA, areaText: "Test Area", line: "5 Test Street" })).toMatchObject({ address: { area: { key: OTHER_AREA, name: { en: "Test Area", ar: "Test Area" } } } });
    expect(readAddress("EG", { governorate: "CAI", area: OTHER_AREA, line: "5 Test Street" })).toEqual({ problems: [{ field: "areaText", problem: "required" }] });
  });
  it("refuses a place that is not listed, or an area of another governorate", () => {
    const alexArea = EGYPT_GOVERNORATES.find((place) => place.key === "ALX")!.areas[0]!;
    expect(readAddress("EG", { governorate: "XXX", area: area.key, line: "x" })).toEqual({ problems: [{ field: "governorate", problem: "unknown" }] });
    expect(readAddress("EG", { governorate: "CAI", area: alexArea.key, line: "x" })).toEqual({ problems: [{ field: "area", problem: "unknown" }] });
    expect(readAddress("EG", {})).toEqual({ problems: [{ field: "line", problem: "required" }, { field: "governorate", problem: "required" }] });
  });
  it("takes a typed city in a country with no list", () => {
    expect(readAddress("SA", { city: "Test City", line: "5 Test Street" })).toEqual({ address: { governorate: null, area: null, city: "Test City", line: "5 Test Street" } });
    expect(readAddress("SA", { line: "x".repeat(201) })).toEqual({ problems: [{ field: "line", problem: "too_long" }, { field: "city", problem: "required" }] });
  });
});

describe("shopperSchema", () => {
  it("keeps the phone in one form and the email in lower case", () => {
    expect(shopperSchema("EG").parse({ name: " Test Shopper ", phone: "010 1234 5678", email: "Shopper-1@Example.TEST" })).toEqual({ name: "Test Shopper", phone: "+201012345678", email: "shopper-1@example.test", note: "" });
  });
  it("says which field is wrong", () => {
    const result = shopperSchema("EG").safeParse({ name: "", phone: "123", email: "not-an-email" });
    expect(result.success).toBe(false);
    expect(result.error!.issues.map((issue) => issue.path[0]).sort()).toEqual(["email", "name", "phone"]);
  });
});

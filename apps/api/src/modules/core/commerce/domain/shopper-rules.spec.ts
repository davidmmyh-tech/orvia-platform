import { addressInputOf, CODE_DIGITS, hourOf, isEmail, newCode, normalEmail, typedCode } from "./shopper-rules";

describe("shopper rules", () => {
  it("keeps an email trimmed and in lower case", () => {
    expect(normalEmail("  Shopper@Example.TEST ")).toBe("shopper@example.test");
    expect(isEmail("shopper@example.test")).toBe(true);
    expect(isEmail("shopper@example")).toBe(false);
    expect(isEmail(`${"a".repeat(250)}@b.cd`)).toBe(false);
  });

  it("makes six-digit codes, zero-padded", () => {
    expect(newCode(() => 42)).toBe("000042");
    expect(newCode()).toMatch(new RegExp(`^\\d{${String(CODE_DIGITS)}}$`));
  });

  it("reads a typed code with spaces and Arabic digits", () => {
    expect(typedCode(" 123 456 ")).toBe("123456");
    expect(typedCode("١٢٣٤٥٦")).toBe("123456");
    expect(typedCode("12345")).toBeNull();
    expect(typedCode("12a456")).toBeNull();
  });

  it("counts by the hour", () => {
    expect(hourOf(new Date("2026-12-20T10:59:59Z"))).toBe(hourOf(new Date("2026-12-20T10:00:00Z")));
    expect(hourOf(new Date("2026-12-20T11:00:00Z"))).toBe(hourOf(new Date("2026-12-20T10:00:00Z")) + 1);
  });

  it("gives a saved address back as the checkout's form takes it", () => {
    const cairo = { key: "cairo", name: { en: "Cairo", ar: "القاهرة" } };
    expect(addressInputOf({ governorate: cairo, area: { key: "maadi", name: { en: "Maadi", ar: "المعادي" } }, city: null, line: "Street 1" })).toEqual({ governorate: "cairo", area: "maadi", line: "Street 1" });
    expect(addressInputOf({ governorate: cairo, area: { key: "other", name: { en: "New place", ar: "New place" } }, city: null, line: "Street 2" })).toEqual({ governorate: "cairo", area: "other", areaText: "New place", line: "Street 2" });
    expect(addressInputOf({ governorate: null, area: null, city: "Dubai", line: "Street 3" })).toEqual({ city: "Dubai", line: "Street 3" });
  });
});

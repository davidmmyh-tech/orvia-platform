import { describe, expect, it } from "vitest";
import { amountText, parseAmount } from "./money";

describe("money", () => {
  it("reads typed amounts in the smallest unit", () => {
    expect(parseAmount("1500")).toBe(150_000);
    expect(parseAmount("1,500")).toBe(150_000);
    expect(parseAmount("49.9")).toBe(4_990);
    expect(parseAmount(" 49.90 ")).toBe(4_990);
    expect(parseAmount("0.01")).toBe(1);
  });

  it("refuses what is not an amount", () => {
    for (const text of ["", "abc", "1.234", "-5", "1e3", "12345678"]) expect(parseAmount(text)).toBeNull();
  });

  it("writes amounts back as text to edit", () => {
    expect(amountText(150_000)).toBe("1500");
    expect(amountText(4_990)).toBe("49.9");
    expect(amountText(4_905)).toBe("49.05");
  });
});

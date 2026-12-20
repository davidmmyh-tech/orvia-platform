import { canAdd, isReference, lineNow, readAnswers, reaches, referenceOf, sameAnswers, wayPrice, waysFor } from "./checkout-rules";

const NOW = new Date("2026-12-20T10:00:00Z");
const product = { publishedAt: NOW, archivedAt: null };
const variant = (overrides: Partial<{ price: number | null; salePrice: number | null; stock: number | null; archivedAt: Date | null }> = {}) => ({ price: 10000, salePrice: null, stock: 5, archivedAt: null, ...overrides });

describe("lineNow", () => {
  it("counts a buyable line at its sale price when it has one", () => {
    expect(lineNow({ quantity: 2, variant: variant({ salePrice: 8000 }), product })).toEqual({ state: "available", counted: 2, unitPrice: 8000 });
  });
  it("counts what is left when fewer are left than asked", () => {
    expect(lineNow({ quantity: 7, variant: variant(), product })).toEqual({ state: "fewer_left", counted: 5, unitPrice: 10000 });
  });
  it("counts nothing of a product taken off the store, an archived variant, or one with no price or stock", () => {
    for (const facts of [
      { variant: variant(), product: { publishedAt: null, archivedAt: null } },
      { variant: variant(), product: { publishedAt: NOW, archivedAt: NOW } },
      { variant: variant({ archivedAt: NOW }), product },
      { variant: variant({ stock: 0 }), product },
      { variant: variant({ stock: null }), product },
      { variant: variant({ price: null }), product },
    ])
      expect(lineNow({ quantity: 1, ...facts })).toMatchObject({ state: "unavailable", counted: 0 });
  });
  it("lets in only what can be bought, up to the stock", () => {
    expect(canAdd(variant(), product, 5)).toBe("ok");
    expect(canAdd(variant(), product, 6)).toBe("not_enough_stock");
    expect(canAdd(variant({ stock: 0 }), product, 1)).toBe("unavailable");
  });
});

describe("shipping", () => {
  const flat = { id: "flat", kind: "delivery" as const, price: 5000, freeOver: 100000, zones: [] };
  const cairo = { id: "cairo", kind: "delivery" as const, price: 3000, freeOver: null, zones: ["CAI", "GIZ"] };
  const pickup = { id: "pickup", kind: "pickup" as const, price: 0, freeOver: null, zones: [] };

  it("reaches a zone listed, every zone when none is listed, and a pick-up every shopper", () => {
    expect(reaches(cairo, "CAI")).toBe(true);
    expect(reaches(cairo, "ALX")).toBe(false);
    expect(reaches(cairo, null)).toBe(false);
    expect(reaches(flat, "ALX")).toBe(true);
    expect(reaches({ kind: "pickup", zones: ["CAI"] }, "ALX")).toBe(true);
  });
  it("is free at or over its amount", () => {
    expect(wayPrice(flat, 99999)).toBe(5000);
    expect(wayPrice(flat, 100000)).toBe(0);
    expect(wayPrice(cairo, 1_000_000)).toBe(3000);
  });
  it("offers the ways that fit, and chooses the shopper's or else the cheapest", () => {
    const ways = [flat, cairo, pickup];
    expect(waysFor(ways, "ALX", 1000, null).fitting.map((way) => way.id)).toEqual(["flat", "pickup"]);
    expect(waysFor(ways, "CAI", 1000, null).chosen?.id).toBe("pickup");
    expect(waysFor([flat, cairo], "CAI", 1000, null).chosen).toMatchObject({ id: "cairo", cost: 3000 });
    expect(waysFor([flat, cairo], "CAI", 100000, null).chosen).toMatchObject({ id: "flat", cost: 0 });
    expect(waysFor(ways, "CAI", 1000, "flat").chosen?.id).toBe("flat");
    expect(waysFor(ways, "ALX", 1000, "cairo").chosen?.id).toBe("pickup");
    expect(waysFor([cairo], "ALX", 1000, null)).toEqual({ fitting: [], chosen: null });
  });
});

describe("answers", () => {
  const fields = [
    { id: "engraving", required: true, maxLength: 10 },
    { id: "note", required: false, maxLength: 20 },
  ];
  it("keeps what is written, tidied, and drops unknown answers", () => {
    expect(readAnswers(fields, { engraving: "  Test   1 ", note: "", other: "x" })).toEqual({ answers: { engraving: "Test 1" } });
  });
  it("says which are missing or too long", () => {
    expect(readAnswers(fields, { note: "x" })).toEqual({ missing: ["engraving"] });
    expect(readAnswers(fields, { engraving: "x".repeat(11) })).toEqual({ tooLong: ["engraving"] });
  });
  it("makes one line of the same answers", () => {
    expect(sameAnswers({ a: "1", b: "2" }, { b: "2", a: "1" })).toBe(true);
    expect(sameAnswers({ a: "1" }, { a: "1", b: "2" })).toBe(false);
  });
});

describe("references", () => {
  it("are 8 letters and digits that are not read as one another", () => {
    const reference = referenceOf(Uint8Array.from({ length: 8 }, (_, index) => index * 31));
    expect(reference).toHaveLength(8);
    expect(isReference(reference)).toBe(true);
    expect(reference).not.toMatch(/[01IOL]/);
    expect(isReference("ABCD1234")).toBe(false);
    expect(() => referenceOf(new Uint8Array(4))).toThrow();
  });
});

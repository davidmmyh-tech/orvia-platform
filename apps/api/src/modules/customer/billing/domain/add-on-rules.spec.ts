import { addOnTotal, parseAddOnPrices } from "./add-on-rules";

describe("add-on rules", () => {
  it("reads stored prices, and a missing or malformed one as not sold", () => {
    expect(parseAddOnPrices({ users: { egypt: 9900, global: 300 }, workspaces: { egypt: 0, global: 1.5 }, aiCredits: { egypt: "x" } })).toEqual({
      users: { egypt: 9900, global: 300 },
      workspaces: { egypt: null, global: null },
      aiCredits: { egypt: null, global: null },
    });
    expect(parseAddOnPrices(null).users).toEqual({ egypt: null, global: null });
  });

  it("charges quantity × the unit price", () => {
    expect(addOnTotal(9900, 3)).toBe(29_700);
  });
});

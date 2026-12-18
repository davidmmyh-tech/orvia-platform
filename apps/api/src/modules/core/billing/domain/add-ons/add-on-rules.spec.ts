import { addOnTotal, parseAddOnPrices } from "./add-on-rules";

describe("add-on rules", () => {
  it("reads stored prices, and a missing or malformed one as not sold", () => {
    expect(parseAddOnPrices({ users: { egypt: 9900, global: 0 }, aiCredits: { egypt: "x", global: 1.5 } })).toEqual({
      users: { egypt: 9900, global: null },
      aiCredits: { egypt: null, global: null },
    });
    // A workspace's one-time price, stored before extra workspaces became renewing lines, is not read.
    expect(parseAddOnPrices({ workspaces: { egypt: 19_900, global: 600 } })).toEqual({ users: { egypt: null, global: null }, aiCredits: { egypt: null, global: null } });
    expect(parseAddOnPrices(null).users).toEqual({ egypt: null, global: null });
  });

  it("charges quantity × the unit price", () => {
    expect(addOnTotal(9900, 3)).toBe(29_700);
  });
});

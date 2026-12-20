import { addOnTotal, parseAddOnPrices } from "./add-on-rules";

describe("add-on rules", () => {
  it("reads stored prices, and a missing or malformed one as not sold", () => {
    expect(parseAddOnPrices({ users: 9900, aiCredits: "x" })).toEqual({ users: 9900, aiCredits: null });
    expect(parseAddOnPrices({ users: 0, aiCredits: 1.5 })).toEqual({ users: null, aiCredits: null });
    // A workspace's one-time price, stored before extra workspaces became renewing lines, is not read.
    expect(parseAddOnPrices({ workspaces: 19_900 })).toEqual({ users: null, aiCredits: null });
    expect(parseAddOnPrices(null).users).toBeNull();
  });

  it("charges quantity × the unit price", () => {
    expect(addOnTotal(9900, 3)).toBe(29_700);
  });
});

import { canPay, editable, endedBadly, holdsStock, moveOf, nextOf, ORDER_STATUSES, shippingFor, stockDeltas } from "./order-rules";

describe("how an order moves", () => {
  it("has exactly the diagram's arrows, and nothing else", () => {
    const arrows = ORDER_STATUSES.flatMap((from) => nextOf(from).map((to) => `${from}>${to}`));
    expect(arrows).toEqual([
      "received>approved",
      "received>cancelled",
      "received>declined",
      "approved>shipped",
      "approved>cancelled",
      "shipped>delivered",
      "shipped>refused_at_delivery",
      "delivered>returned",
    ]);
    expect(moveOf("received", "shipped")).toBeNull();
    expect(moveOf("cancelled", "approved")).toBeNull();
    expect(moveOf("returned", "delivered")).toBeNull();
  });

  it("takes stock on approval, gives it back when an approved order is cancelled, and asks on a return or a refusal", () => {
    expect(moveOf("received", "approved")!.stock).toBe("reserve");
    expect(moveOf("received", "cancelled")!.stock).toBeNull();
    expect(moveOf("approved", "cancelled")!.stock).toBe("release");
    expect(moveOf("shipped", "refused_at_delivery")!.stock).toBe("choose");
    expect(moveOf("delivered", "returned")!.stock).toBe("choose");
  });

  it("marks a cash order paid on delivery only, and tells the shopper at each step", () => {
    expect(moveOf("shipped", "delivered")!.paysCash).toBe(true);
    expect(ORDER_STATUSES.flatMap((from) => nextOf(from).filter((to) => moveOf(from, to)!.paysCash))).toEqual(["delivered"]);
    expect(moveOf("received", "approved")!.email).toBe("approved");
    expect(moveOf("received", "declined")!.email).toBe("ended");
  });
});

describe("payment by hand", () => {
  it("can be marked paid, undone, and given back only once paid", () => {
    expect(canPay("unpaid", "paid")).toBe(true);
    expect(canPay("paid", "unpaid")).toBe(true);
    expect(canPay("paid", "refunded")).toBe(true);
    expect(canPay("unpaid", "refunded")).toBe(false);
    expect(canPay("paid", "paid")).toBe(false);
  });
});

describe("editing", () => {
  it("is open until it ships, and only an approved or shipped order holds stock", () => {
    expect(ORDER_STATUSES.filter(editable)).toEqual(["received", "approved"]);
    expect(ORDER_STATUSES.filter(holdsStock)).toEqual(["approved", "shipped"]);
    expect(endedBadly("returned")).toBe(true);
    expect(endedBadly("delivered")).toBe(false);
  });

  it("moves stock by the difference per variant", () => {
    const before = [{ variantId: "a", quantity: 2 }, { variantId: "b", quantity: 1 }];
    const after = [{ variantId: "a", quantity: 3 }];
    expect([...stockDeltas(before, after)]).toEqual([["a", 1], ["b", -1]]);
    expect(stockDeltas(before, before).size).toBe(0);
  });

  it("works shipping out again: free over its amount", () => {
    expect(shippingFor({ price: 5000, freeOver: 100000 }, 90000)).toBe(5000);
    expect(shippingFor({ price: 5000, freeOver: 100000 }, 100000)).toBe(0);
    expect(shippingFor({ price: 5000, freeOver: null }, 1e9)).toBe(5000);
  });
});

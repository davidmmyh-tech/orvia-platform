import { canPay, editable, endedBadly, holdsStock, moveOf, nextOf, ORDER_STATUSES, shippingFor, stockDeltas, stockOfMove } from "./order-rules";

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
    const cash = (paymentStatus: "unpaid" | "paid" | "refunded") => ({ paymentMethod: "cash" as const, paymentStatus });
    expect(canPay(cash("unpaid"), "paid")).toBe(true);
    expect(canPay(cash("paid"), "unpaid")).toBe(true);
    expect(canPay(cash("paid"), "refunded")).toBe(true);
    expect(canPay(cash("unpaid"), "refunded")).toBe(false);
    expect(canPay(cash("paid"), "paid")).toBe(false);
  });

  it("is never by hand for an online payment: the gateway marks it", () => {
    expect(canPay({ paymentMethod: "online", paymentStatus: "paid" }, "refunded")).toBe(false);
    expect(canPay({ paymentMethod: "online", paymentStatus: "unpaid" }, "paid")).toBe(false);
  });
});

describe("an order held at placing", () => {
  it("takes no stock again when approved, and gives it back when declined or cancelled before that", () => {
    expect(stockOfMove(moveOf("received", "approved")!, "approved", true)).toBeNull();
    expect(stockOfMove(moveOf("received", "declined")!, "declined", true)).toBe("release");
    expect(stockOfMove(moveOf("received", "cancelled")!, "cancelled", true)).toBe("release");
    expect(stockOfMove(moveOf("approved", "cancelled")!, "cancelled", true)).toBe("release");
    expect(stockOfMove(moveOf("shipped", "delivered")!, "delivered", true)).toBeNull();
  });

  it("changes nothing for an order that was not", () => {
    expect(stockOfMove(moveOf("received", "approved")!, "approved", false)).toBe("reserve");
    expect(stockOfMove(moveOf("received", "declined")!, "declined", false)).toBeNull();
  });

  it("cannot be moved by the merchant while it waits for its payment", () => {
    expect(nextOf("awaiting_payment")).toEqual([]);
  });
});

describe("editing", () => {
  it("is open until it ships, and only an approved or shipped order holds stock", () => {
    expect(ORDER_STATUSES.filter((status) => editable({ status, paymentMethod: "cash" }))).toEqual(["received", "approved"]);
    expect(ORDER_STATUSES.filter((status) => editable({ status, paymentMethod: "online" }))).toEqual([]);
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

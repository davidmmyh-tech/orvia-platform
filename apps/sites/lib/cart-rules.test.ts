import { describe, expect, it } from "vitest";
import { cartCookie, cartProblemOf, cartToken, chatLink, discountLine, nextOf, orderMessage, orderPaymentNote, readCartForm, withProblem } from "./cart-rules";

const VARIANT = "00000000-0000-4000-8000-0000000000a1";
const FIELD = "00000000-0000-4000-8000-0000000000b1";
const form = (entries: Array<[string, string]>) => {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
};

describe("a shopper's cart on the store's host", () => {
  it("keeps the cart in a cookie of this host only, readable by no script, and forgets it", () => {
    expect(cartCookie("t".repeat(43), true)).toBe(`orvistra_cart=${"t".repeat(43)}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax; Secure`);
    expect(cartCookie(null, false)).toBe("orvistra_cart=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
    expect(cartToken("t".repeat(43))).toBe("t".repeat(43));
    expect(cartToken("not a token")).toBeNull();
    expect(cartToken(undefined)).toBeNull();
  });

  it("reads a product's form with its answers, and a cart line's change", () => {
    expect(readCartForm(form([["variantId", VARIANT], ["quantity", "2"], ["next", "/ar/cart"], [`answer.${FIELD}`, "Test A"], ["answer.nope", "x"], [`answer.${VARIANT}`, " "]]), "/cart")).toEqual({
      kind: "add",
      next: "/ar/cart",
      body: { variantId: VARIANT, quantity: 2, answers: { [FIELD]: "Test A" } },
    });
    expect(readCartForm(form([["lineId", VARIANT], ["quantity", "0"]]), "/cart")).toEqual({ kind: "change", next: "/cart", lineId: VARIANT, quantity: 0 });
    expect(readCartForm(form([["variantId", VARIANT], ["quantity", "0"]]), "/cart")).toBeNull();
    expect(readCartForm(form([["variantId", "x"], ["quantity", "1"]]), "/cart")).toBeNull();
  });

  it("reads a discount code typed in, and taking it out; an empty or overlong code is not sent", () => {
    expect(readCartForm(form([["code", "  save10 "], ["next", "/cart"]]), "/cart")).toEqual({ kind: "code", next: "/cart", code: "save10" });
    expect(readCartForm(form([["removeCode", "1"]]), "/cart")).toEqual({ kind: "uncode", next: "/cart" });
    expect(readCartForm(form([["code", "   "]]), "/cart")).toBeNull();
    expect(readCartForm(form([["code", "A".repeat(65)]]), "/cart")).toBeNull();
    expect(cartProblemOf("discount_code_unknown")).toBe("discount_code_unknown");
    expect(cartProblemOf("discount_used_up")).toBe("discount_used_up");
  });

  it("names a discount by its code, else its name, else the word alone", () => {
    const say = (text: { en: string; ar: string }) => text.en;
    expect(discountLine("Discount", { kind: "code", code: "SAVE10", name: { en: "", ar: "" }, amount: 100 }, say)).toBe("Discount · SAVE10");
    expect(discountLine("Discount", { kind: "automatic", code: null, name: { en: "Summer", ar: "" }, amount: 100 }, say)).toBe("Discount · Summer");
    expect(discountLine("Discount", { kind: "automatic", code: null, name: { en: " ", ar: "" }, amount: 100 }, say)).toBe("Discount");
  });

  it("sends the shopper only to an address on this host", () => {
    expect(nextOf("/ar/cart", "/cart")).toBe("/ar/cart");
    for (const outside of ["//evil.test/cart", "https://evil.test", "/\\evil.test", null]) expect(nextOf(outside, "/cart")).toBe("/cart");
    expect(withProblem("/cart", "not_enough_stock")).toBe("/cart?problem=not_enough_stock");
    expect(cartProblemOf("not_enough_stock")).toBe("not_enough_stock");
    expect(cartProblemOf("validation_failed")).toBe("failed");
  });

  it("writes an order as a chat message to the store's number", () => {
    const message = orderMessage("Order ABCD2345 at Test store:", [{ quantity: 2, title: "Test mug", options: "Red" }, { quantity: 1, title: "Test bag", options: "" }], "Total: EGP 200.00");
    expect(message).toBe("Order ABCD2345 at Test store:\n2 × Test mug (Red)\n1 × Test bag\nTotal: EGP 200.00");
    expect(chatLink("+201000000001", "a b")).toBe("https://wa.me/201000000001?text=a%20b");
  });
});

describe("what the order's page says about paying", () => {
  const order = (more: Partial<Parameters<typeof orderPaymentNote>[0]>) => orderPaymentNote({ status: "received", paymentMethod: "online", paymentStatus: "unpaid", payment: null, ...more });
  const waiting = { state: "pending" as const, payUrl: "https://gateway.example.test/pay", holdUntil: "2026-12-20T10:30:00.000Z" };

  it("says cash for a cash order", () => {
    expect(order({ paymentMethod: "cash" })).toBe("cash");
  });

  it("offers to pay while the order waits for its payment", () => {
    expect(order({ status: "awaiting_payment", payment: waiting })).toBe("pay");
  });

  it("says how an unpaid order ended", () => {
    expect(order({ status: "cancelled", payment: { ...waiting, state: "expired", payUrl: null } })).toBe("ended");
    expect(order({ status: "cancelled", payment: { ...waiting, state: "failed", payUrl: null } })).toBe("failed");
  });

  it("says a paid order is paid, to be refunded once it ended, and refunded", () => {
    expect(order({ paymentStatus: "paid" })).toBe("paid");
    expect(order({ status: "declined", paymentStatus: "paid" })).toBe("refund");
    expect(order({ status: "declined", paymentStatus: "refunded" })).toBe("refunded");
  });
});

import { readKeys, sameAsAsked, stepsOf } from "./online-payment-rules";

const asked = { id: "p1", storeId: "s1", orderId: "o1", amount: 12_500, currency: "EGP" };
const told = { paymentId: "p1", storeId: "s1", orderId: "o1", amount: 12_500, currency: "egp", status: "paid" as const };

describe("a gateway's word about a payment", () => {
  it("counts only when the store, order, payment, amount and currency all match", () => {
    expect(sameAsAsked(asked, told)).toBe(true);
    expect(sameAsAsked(asked, { ...told, amount: 12_499 })).toBe(false);
    expect(sameAsAsked(asked, { ...told, currency: "USD" })).toBe(false);
    expect(sameAsAsked(asked, { ...told, storeId: "s2" })).toBe(false);
    expect(sameAsAsked(asked, { ...told, orderId: "o2" })).toBe(false);
    expect(sameAsAsked(asked, { ...told, paymentId: "p2" })).toBe(false);
  });

  it("moves a waiting payment once, and a paid one only to refunded", () => {
    expect(stepsOf("pending", "paid")).toEqual(["paid"]);
    expect(stepsOf("starting", "failed")).toEqual(["failed"]);
    expect(stepsOf("pending", "pending")).toEqual([]);
    expect(stepsOf("pending", "refunded")).toEqual(["paid", "refunded"]);
    expect(stepsOf("paid", "paid")).toEqual([]);
    expect(stepsOf("paid", "refunded")).toEqual(["refunded"]);
    expect(stepsOf("refunded", "refunded")).toEqual([]);
  });

  it("marks money that came after its order ended, so it can be given back", () => {
    expect(stepsOf("expired", "paid")).toEqual(["late_paid"]);
    expect(stepsOf("failed", "paid")).toEqual(["late_paid"]);
    expect(stepsOf("expired", "failed")).toEqual([]);
  });
});

describe("the keys the merchant types", () => {
  const fields = [{ name: "secretKey" }, { name: "accountId" }];

  it("are every field once, trimmed", () => {
    expect(readKeys(fields, { secretKey: " sk ", accountId: "a1" })).toEqual({ secretKey: "sk", accountId: "a1" });
  });

  it("are refused with a field missing, empty, too long, or one the gateway does not ask", () => {
    expect(readKeys(fields, { secretKey: "sk" })).toBeNull();
    expect(readKeys(fields, { secretKey: "sk", accountId: "  " })).toBeNull();
    expect(readKeys(fields, { secretKey: "x".repeat(501), accountId: "a" })).toBeNull();
    expect(readKeys(fields, { secretKey: "sk", accountId: "a", other: "x" })).toBeNull();
    expect(readKeys(fields, { secretKey: 1, accountId: "a" })).toBeNull();
  });
});

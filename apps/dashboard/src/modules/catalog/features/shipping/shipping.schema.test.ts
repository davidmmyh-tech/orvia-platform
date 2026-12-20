import { describe, expect, it } from "vitest";
import type { ShippingWay } from "../../shared/catalog.service";
import { asInput, orderChatSchema, toOrderChatPhone, toWayInput, waySchema, wayValues } from "./shipping.schema";

const text = (en: string, ar = "") => ({ en, ar });
const courier: ShippingWay = { id: "w1", kind: "delivery", name: text("Courier"), price: 5000, freeOver: 50000, zones: ["CAI"], deliveryTime: text("2 to 4 days"), pickupAddress: null };
const issues = (values: object) => {
  const result = waySchema(2).safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => [issue.path.join("."), issue.message]);
};

describe("a shipping way", () => {
  it("round-trips a saved way through the form", () => {
    const values = wayValues(courier, 2);
    expect(values).toMatchObject({ price: "50.00", freeOver: "500.00", everywhere: false, zones: ["CAI"] });
    expect(toWayInput(values, 2)).toEqual(asInput(courier));
  });

  it("needs a name, a price of 0 or more, places when not everywhere, and an address for a pick-up", () => {
    const fresh = wayValues(undefined, 2);
    expect(issues({ ...fresh, everywhere: false })).toEqual([
      ["name.root", "validation.required"],
      ["price", "catalog.variant.notAnAmount"],
      ["zones", "catalog.shipping.zones.none"],
    ]);
    expect(issues({ ...wayValues(undefined, 2, "pickup"), name: text("Pick up"), price: "0" })).toEqual([["pickupAddress.root", "validation.required"]]);
    expect(issues({ ...fresh, name: text("Courier"), price: "50", freeOver: "0" })).toEqual([["freeOver", "catalog.variant.notAnAmount"]]);
  });

  it("sends a pick-up with no places, and a delivery everywhere with none", () => {
    const pickup = { ...wayValues(undefined, 2, "pickup"), name: text("Pick up"), price: "0", zones: ["CAI"], everywhere: false, pickupAddress: text("Test shop") };
    expect(toWayInput(pickup, 2)).toMatchObject({ kind: "pickup", price: 0, zones: [], pickupAddress: text("Test shop"), freeOver: null });
    expect(toWayInput({ ...wayValues(courier, 2), everywhere: true }, 2).zones).toEqual([]);
  });
});

describe("the number for orders through chat", () => {
  it("takes the store's country's phones, or nothing", () => {
    expect(orderChatSchema("EG").safeParse({ phone: "0100 000 0001" }).success).toBe(true);
    expect(orderChatSchema("EG").safeParse({ phone: "12345" }).success).toBe(false);
    expect(orderChatSchema("AE").safeParse({ phone: "+971 50 123 4567" }).success).toBe(true);
    expect(toOrderChatPhone({ phone: "  " })).toBeNull();
  });
});

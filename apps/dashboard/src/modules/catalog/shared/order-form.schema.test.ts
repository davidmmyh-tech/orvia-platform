import { describe, expect, it } from "vitest";
import { addLine, addressValues, ORDER_QUANTITY_MAX, toAddressInput, toTypeBody, typeOrderDefaults, typeOrderSchema } from "./order-form.schema";

const line = { variantId: "v1", label: "Test product 1", quantity: 1 };
const filled = { ...typeOrderDefaults("en"), name: "Test Shopper 1", phone: "01000000001", way: "way-1", lines: [line] };
const issues = (values: unknown) => {
  const read = typeOrderSchema("EG").safeParse(values);
  return read.success ? [] : read.error.issues.map((issue) => `${issue.path.join(".")}:${issue.message}`);
};

describe("an order typed in", () => {
  it("takes a name, a phone the country uses, a way and an item; the email is optional", () => {
    expect(issues(filled)).toEqual([]);
    expect(issues({ ...filled, name: " ", phone: "12", way: "", lines: [] })).toEqual(["name:validation.required", "phone:orders.type.phone.invalid", "way:validation.pickOne", "lines:orders.type.noItems"]);
    expect(issues({ ...filled, email: "not an email" })).toEqual(["email:validation.email"]);
  });

  it("checks the address only for a delivery", () => {
    expect(issues({ ...filled, delivery: true })).toContain("address.line:validation.required");
    expect(issues({ ...filled, delivery: false })).toEqual([]);
  });

  it("sends the email only when typed, and the address only for a delivery", () => {
    expect(toTypeBody(filled)).toEqual({ shopper: { name: "Test Shopper 1", phone: "01000000001" }, way: "way-1", language: "en", lines: [{ variantId: "v1", quantity: 1 }] });
    expect(toTypeBody({ ...filled, cameFrom: "instagram", campaignId: "c1" })).toMatchObject({ cameFrom: "instagram", campaignId: "c1" });
    const body = toTypeBody({ ...filled, email: " shopper-1@example.test ", delivery: true, address: { governorate: "cairo", area: "", areaText: "", city: "", line: "1 Test Street" } });
    expect(body.shopper).toEqual({ name: "Test Shopper 1", phone: "01000000001", email: "shopper-1@example.test" });
    expect(body.address).toEqual({ governorate: "cairo", line: "1 Test Street" });
  });

  it("adds to an item added again, up to the most", () => {
    expect(addLine([line], { ...line, quantity: 2 })).toEqual([{ ...line, quantity: 3 }]);
    expect(addLine([{ ...line, quantity: ORDER_QUANTITY_MAX }], line)[0]!.quantity).toBe(ORDER_QUANTITY_MAX);
    expect(addLine([line], { ...line, variantId: "v2" })).toHaveLength(2);
  });
});

describe("an address", () => {
  it("reads one an order kept, a typed area included, and sends only what is filled", () => {
    expect(addressValues(null).line).toBe("");
    expect(addressValues({ governorate: { key: "cairo", name: { en: "Cairo", ar: "" } }, area: { key: "other", name: { en: "Test Area", ar: "" } }, city: null, line: "1 Test Street" })).toEqual({ governorate: "cairo", area: "other", areaText: "Test Area", city: "", line: "1 Test Street" });
    expect(toAddressInput({ governorate: "cairo", area: "", areaText: " ", city: "", line: "1 Test Street" })).toEqual({ governorate: "cairo", line: "1 Test Street" });
  });
});

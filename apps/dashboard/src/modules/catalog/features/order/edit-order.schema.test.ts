import { describe, expect, it } from "vitest";
import { order } from "../../shared/order-test-fixtures";
import { editOrderSchema, editOrderValues, toEditBody } from "./edit-order.schema";

const label = () => "Test product 1";

describe("editing an order", () => {
  it("keeps at least one item", () => {
    const values = editOrderValues(order, label);
    expect(editOrderSchema("EG", false).safeParse(values).success).toBe(true);
    const none = editOrderSchema("EG", false).safeParse({ ...values, lines: values.lines.map((line) => ({ ...line, quantity: 0 })) });
    expect(none.success ? [] : none.error.issues.map((issue) => issue.message)).toEqual(["orders.edit.keepOne"]);
  });

  it("checks a delivery's address", () => {
    const values = { ...editOrderValues(order, label), address: { governorate: "", area: "", areaText: "", city: "", line: "" } };
    expect(editOrderSchema("EG", true).safeParse(values).success).toBe(false);
    expect(editOrderSchema("EG", false).safeParse(values).success).toBe(true);
  });

  it("sends only the quantities that changed, and a delivery's address", () => {
    const values = editOrderValues(order, label);
    expect(toEditBody(values, order).lines).toEqual([]);
    const body = toEditBody({ ...values, lines: [{ ...values.lines[0]!, quantity: 1 }] }, order);
    expect(body.lines).toEqual([{ id: "l1", quantity: 1 }]);
    expect(body.address).toEqual({ governorate: "cairo", area: "area-1", line: "1 Test Street" });
    expect(toEditBody(values, { ...order, way: { ...order.way, kind: "pickup" } }).address).toBeUndefined();
  });
});

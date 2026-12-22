import { asText } from "./workspace-readers";

/** docs/features/ai-and-chat.md, Reading */
describe("what a reader hands the model", () => {
  it("leaves out a shopper's details, addresses, costs and secrets, at any depth, and empty values", () => {
    const text = asText({ items: [{ reference: "A1", shopperName: "Test Shopper", shopperPhone: "+201000000000", total: 45000, address: { street: "x" }, lines: [] }], variants: [{ price: 100, cost: 40, sku: null }], token: "t" });
    expect(JSON.parse(text)).toEqual({ items: [{ reference: "A1", total: 45000 }], variants: [{ price: 100 }] });
  });

  it("hands a sentence through as it is", () => {
    expect(asText("No product by that name.")).toBe("No product by that name.");
  });
});

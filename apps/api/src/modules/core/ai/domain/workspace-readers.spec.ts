import { asText, WorkspaceReaders } from "./workspace-readers";

/** Stage 12: a reader named putOn was registered, and "READ putOn" was no read line: it was shown to the person. */
describe("a reader's name", () => {
  const reader = (name: string) => ({ name, about: "a thing", read: async () => "found" });

  it("is one a read line can carry, or the API does not start", () => {
    const readers = new WorkspaceReaders({ setContext: () => undefined } as never);
    for (const name of ["putOn", "products", "store_pages"]) expect(() => readers.register(reader(name))).not.toThrow();
    for (const name of ["put-on", "put on", "2nd", "", "المنتجات", "ORDERS"]) expect(() => readers.register(reader(name))).toThrow();
    // One word asks for one reader, whatever its case.
    expect(() => readers.register(reader("puton"))).toThrow();
  });
});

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

import { trackAddresses } from "./post-link-rules";

const link = { address: "https://test-store-1.stores.test", code: "abcdefgh23" };

describe("the store's link in a post's text", () => {
  it("tracks the store's own addresses, with their page, and keeps the sentence", () => {
    expect(trackAddresses("Order at https://test-store-1.stores.test/products/bag-1. Today!", link)).toBe("Order at https://test-store-1.stores.test/products/bag-1?via=abcdefgh23. Today!");
    expect(trackAddresses("اطلب من test-store-1.stores.test، الآن", link)).toBe("اطلب من https://test-store-1.stores.test/?via=abcdefgh23، الآن");
    expect(trackAddresses("Test-Store-1.stores.test.", link)).toBe("https://test-store-1.stores.test/?via=abcdefgh23.");
  });

  it("leaves a text that names no address of the store", () => {
    for (const text of ["Shop now", "my-test-store-1.stores.test", "test-store-1.stores.test.evil.example", "https://evil.example/test-store-1.stores.test", "a@test-store-1.stores.test"]) expect(trackAddresses(text, link)).toBeNull();
  });
});

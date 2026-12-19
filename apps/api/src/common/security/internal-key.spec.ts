import { keyMatches, shopperIpOf } from "./internal-key";

const KEY = "test-internal-key-000000000000000000";
const OLD = "test-internal-key-111111111111111111";

describe("the internal key", () => {
  it("accepts the current key and the previous one, so a key can be rotated with both valid", () => {
    expect(keyMatches(KEY, [KEY, OLD])).toBe(true);
    expect(keyMatches(OLD, [KEY, OLD])).toBe(true);
  });

  it("refuses a wrong key, a missing key, and everything when no key is set", () => {
    expect(keyMatches("test-internal-key-222222222222222222", [KEY, OLD])).toBe(false);
    expect(keyMatches(KEY.slice(0, -1), [KEY])).toBe(false);
    expect(keyMatches(undefined, [KEY])).toBe(false);
    expect(keyMatches("", [KEY])).toBe(false);
    expect(keyMatches(KEY, [undefined, undefined])).toBe(false);
    expect(keyMatches("", [undefined, ""])).toBe(false);
  });

  it("takes a forwarded shopper address only when it is one", () => {
    expect(shopperIpOf("203.0.113.7")).toBe("203.0.113.7");
    expect(shopperIpOf("2001:db8::1")).toBe("2001:db8::1");
    expect(shopperIpOf("203.0.113.7, 10.0.0.1")).toBeNull();
    expect(shopperIpOf("not-an-address")).toBeNull();
    expect(shopperIpOf(undefined)).toBeNull();
  });
});

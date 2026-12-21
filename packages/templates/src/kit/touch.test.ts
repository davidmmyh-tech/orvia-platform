import { describe, expect, it } from "vitest";
import { isLinkCode, readTouch, TOUCH_DAYS, trackedUrl, writeTouch } from "./touch.ts";

const now = new Date("2027-02-10T12:00:00Z");
const before = (days: number) => new Date(now.getTime() - Math.round(days * 24 * 60 * 60) * 1000);

describe("where a visitor came from", () => {
  it("reads back what it wrote", () => {
    for (const touch of [{ kind: "link", code: "abcdefgh23", at: before(1) }, { kind: "search", at: before(2) }] as const) expect(readTouch(writeTouch(touch), now)).toEqual(touch);
  });

  it("forgets a source after its days", () => {
    expect(readTouch(writeTouch({ kind: "search", at: before(TOUCH_DAYS) }), now)).not.toBeNull();
    expect(readTouch(writeTouch({ kind: "search", at: before(TOUCH_DAYS + 0.01) }), now)).toBeNull();
  });

  it("reads nothing from a text that is not one, or from a time to come", () => {
    for (const text of [null, undefined, "", "search", "search.x", "link.1801000000", "link.UPPERCASE1.1801000000", "direct.1801000000", "search.a.1801000000"]) expect(readTouch(text, now)).toBeNull();
    expect(readTouch(writeTouch({ kind: "search", at: before(-1) }), now)).toBeNull();
  });

  it("puts a link's code on the store's address, beside what a page's address has", () => {
    expect(trackedUrl("https://test-store-1.stores.test", "abcdefgh23")).toBe("https://test-store-1.stores.test/?via=abcdefgh23");
    expect(trackedUrl("http://test-store-1.localhost:3001/products?sort=new", "abcdefgh23")).toBe("http://test-store-1.localhost:3001/products?sort=new&via=abcdefgh23");
  });

  it("knows a code by its shape", () => {
    expect(isLinkCode("abcdefgh23")).toBe(true);
    for (const text of ["abcdefgh2", "abcdefgh234", "abcdefgh01", "ABCDEFGH23", null]) expect(isLinkCode(text)).toBe(false);
  });
});

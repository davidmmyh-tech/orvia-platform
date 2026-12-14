import { shouldHold } from "./storage-checks";

describe("shouldHold", () => {
  it("holds only when blobs with no row are many, and most of what is stored", () => {
    expect(shouldHold(0, 0)).toBe(false);
    expect(shouldHold(20, 20)).toBe(false);
    expect(shouldHold(21, 23)).toBe(true);
    expect(shouldHold(21, 42)).toBe(false);
    expect(shouldHold(500, 10_000)).toBe(false);
    expect(shouldHold(6_000, 10_000)).toBe(true);
  });
});

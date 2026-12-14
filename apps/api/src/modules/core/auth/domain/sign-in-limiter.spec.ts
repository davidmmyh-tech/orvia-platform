import { delayAfter, MAX_DELAY_MS } from "./sign-in-limiter";

describe("delayAfter", () => {
  it("lets the first 4 failures through without a wait", () => {
    for (const failures of [0, 1, 2, 3, 4]) expect(delayAfter(failures)).toBe(0);
  });

  it("waits 1 second after the 5th, doubling each time", () => {
    expect(delayAfter(5)).toBe(1_000);
    expect(delayAfter(6)).toBe(2_000);
    expect(delayAfter(9)).toBe(16_000);
  });

  it("never waits more than 15 minutes", () => {
    expect(delayAfter(20)).toBe(MAX_DELAY_MS);
    expect(delayAfter(500)).toBe(MAX_DELAY_MS);
  });
});

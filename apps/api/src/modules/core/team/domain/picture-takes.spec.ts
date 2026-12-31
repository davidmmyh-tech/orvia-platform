import { PICTURE_TAKES, takeAt, takeNote } from "./picture-takes";

/** docs/features/plan-and-tasks.md, No two pictures alike */
describe("a campaign's takes", () => {
  it("gives each product picture its take in turn, and starts again after the last", () => {
    expect([1, 2, 3, 4, 5, 6].map((place) => takeAt(place).id)).toEqual(["front", "angle", "place", "above", "low", "front"]);
    expect(new Set(PICTURE_TAKES.map((take) => take.id)).size).toBe(PICTURE_TAKES.length);
  });

  it("changes how the product is seen, never the product", () => {
    for (const [index] of PICTURE_TAKES.entries()) {
      expect(takeNote(index + 1)).toContain("exactly as in its photos");
      // Never another state of it.
      expect(takeNote(index + 1)).not.toMatch(/open|worn|poured|held|used by/i);
    }
  });
});

import { describe, expect, it } from "vitest";
import { blockedReason, isPicture, toggled, withAdded } from "./library-rules";

const file = (id: string) => ({ id });

describe("library rules", () => {
  it("a photo, a logo and a design are pictures; a 3D model is not", () => {
    expect(isPicture({ kind: "photo" })).toBe(true);
    expect(isPicture({ kind: "logo" })).toBe(true);
    expect(isPicture({ kind: "generated_design" })).toBe(true);
    expect(isPicture({ kind: "generated_model" })).toBe(false);
  });

  it("says why a file cannot be chosen", () => {
    expect(blockedReason({ id: "a", kind: "generated_model" }, [])).toBe("notPicture");
    expect(blockedReason({ id: "a", kind: "photo" }, ["a"])).toBe("added");
    expect(blockedReason({ id: "a", kind: "photo" }, ["b"])).toBeNull();
  });

  it("a click adds a file while there is room, and takes a chosen one out", () => {
    expect(toggled([], file("a"), 2)).toEqual([file("a")]);
    expect(toggled([file("a")], file("a"), 2)).toEqual([]);
    expect(toggled([file("a"), file("b")], file("c"), 2)).toEqual([file("a"), file("b")]);
    // At the limit a chosen file can still be taken out.
    expect(toggled([file("a"), file("b")], file("b"), 2)).toEqual([file("a")]);
  });

  it("uploads are added up to the limit, each once, and the rest are counted", () => {
    expect(withAdded([file("a")], [file("a"), file("b"), file("c"), file("d")], 3)).toEqual({
      chosen: [file("a"), file("b"), file("c")],
      leftOut: 1,
    });
    expect(withAdded([], [file("a")], 4)).toEqual({ chosen: [file("a")], leftOut: 0 });
  });
});

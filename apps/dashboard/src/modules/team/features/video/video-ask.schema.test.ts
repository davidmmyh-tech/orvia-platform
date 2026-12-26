import { describe, expect, it } from "vitest";
import { storyboardProblem } from "../../shared/brief";
import { moved, shapeFor, toAskVideo, VIDEO_ASK_DEFAULTS } from "./video-ask.schema";

const picture = (fileId: string, line = "") => ({ kind: "picture" as const, fileId, picture: null, line });
const product = (photos: string[], extra: object = {}) => ({ kind: "product" as const, photos, line: "", example: null, ...extra });
const problemOf = (scenes: Parameters<typeof storyboardProblem>[0]["scenes"]) => storyboardProblem({ ...VIDEO_ASK_DEFAULTS, scenes });

/** docs/features/videos.md, The ask */
describe("the form rules of asking for a video", () => {
  it("opens as an empty storyboard: tall, not a loop, no note and no scene", () => {
    expect(VIDEO_ASK_DEFAULTS).toEqual({ shape: "tall", loop: false, note: "", scenes: [], sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true } });
  });

  it("needs one scene at least, and takes six pictures at most", () => {
    expect(problemOf([])).toBe("empty");
    expect(problemOf([picture("a")])).toBeNull();
    expect(problemOf(["a", "b", "c", "d", "e", "f"].map((id) => picture(id)))).toBeNull();
    expect(problemOf(["a", "b", "c", "d", "e", "f", "g"].map((id) => picture(id)))).toBe("tooMany");
  });

  it("sends the scenes in their order with the shape and the loop, and leaves an empty note and an empty line out", () => {
    expect(toAskVideo({ shape: "wide", loop: false, note: "", scenes: [picture("b"), picture("a")] })).toEqual({ shape: "wide", loop: false, scenes: [{ kind: "picture", fileId: "b" }, { kind: "picture", fileId: "a" }], sound: { music: { on: true }, voice: { on: false } }, on: { logo: true } });
    expect(toAskVideo({ shape: "tall", loop: true, note: "  Slow and calm  ", scenes: [picture("a", "  Steam rises  ")] })).toEqual({ shape: "tall", loop: true, note: "Slow and calm", scenes: [{ kind: "picture", fileId: "a", line: "Steam rises" }], sound: { music: { on: false }, voice: { on: false } }, on: { logo: false } });
    // A picture scene sends nothing of a product scene, whatever it still holds.
    expect(toAskVideo({ ...VIDEO_ASK_DEFAULTS, scenes: [{ ...picture("a"), photos: ["p"], example: "s" }] })).toEqual({ shape: "tall", loop: false, scenes: [{ kind: "picture", fileId: "a" }], sound: { music: { on: true }, voice: { on: false } }, on: { logo: true } });
  });

  it("a product scene needs a photo of the product, and a video takes three of them at most; it is sent with its photos, its setting and its scene example", () => {
    expect(problemOf([product([])])).toBe("photos");
    expect(problemOf([picture("a"), product(["p"]), product(["p"]), product(["p"])])).toBeNull();
    expect(problemOf([product(["p"]), product(["p"]), product(["p"]), product(["p"])])).toBe("tooMany");
    expect(toAskVideo({ shape: "wide", loop: false, note: "Calm", scenes: [product(["a", "b"], { line: "On a marble counter", example: "s" }), picture("c")] })).toEqual({
      shape: "wide",
      loop: false,
      note: "Calm",
      scenes: [{ kind: "product", photos: ["a", "b"], line: "On a marble counter", example: "s" }, { kind: "picture", fileId: "c" }],
      sound: { music: { on: true }, voice: { on: false } },
      on: { logo: true },
    });
    // No setting written and no example: the role fills only what was left open.
    expect(toAskVideo({ ...VIDEO_ASK_DEFAULTS, scenes: [product(["a"])] })).toEqual({ shape: "tall", loop: false, scenes: [{ kind: "product", photos: ["a"] }], sound: { music: { on: true }, voice: { on: false } }, on: { logo: true } });
  });

  it("moves a scene one place, and leaves the ends where they are", () => {
    expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moved(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });

  it("opens on the shape that suits the place a video is asked for, and on its default where the place names none", () => {
    expect(shapeFor([16, 9])).toBe("wide");
    expect(shapeFor([4, 5])).toBe("tall");
    expect(shapeFor([1, 1])).toBe("square");
    expect(shapeFor(undefined)).toBe(VIDEO_ASK_DEFAULTS.shape);
  });
});

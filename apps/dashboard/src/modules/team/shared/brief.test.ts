import { describe, expect, it } from "vitest";
import { briefOf, briefOrNone, briefPartOf, EMPTY_STORYBOARD, isLongBrief, moved, type SceneBrief, type Storyboard, storyboardOf, storyboardProblem } from "./brief";

const picture = (fileId: string | null, extra: Partial<SceneBrief> = {}): SceneBrief => ({ kind: "picture", fileId, picture: null, line: "", ...extra });
const product = (photos: string[], extra: Partial<SceneBrief> = {}): SceneBrief => ({ kind: "product", photos, line: "", example: null, ...extra });
const board = (scenes: SceneBrief[], extra: Partial<Storyboard> = {}): Storyboard => ({ ...EMPTY_STORYBOARD, scenes, ...extra });
/** A page that has only its kind is decided; a product row left empty is not sent. */
describe("what is sent of a brief", () => {
  it("keeps a page's kind alone, and leaves out a product with neither a name nor a photo", () => {
    expect(briefOrNone({ page: { kind: "offer", purpose: "", sections: [] } })).toEqual({ page: { kind: "offer", purpose: "", sections: [] } });
    expect(briefOrNone({ pictures: [{ ...shown("A shelf"), products: [{ name: " Tote ", photos: [] }, { name: " ", photos: [] }] }] })!.pictures![0]!.products).toEqual([{ name: "Tote", photos: [] }]);
  });
});

const shown = (shows: string) => ({ shows, products: [], format: null });

/** docs/features/plan-and-tasks.md, Briefs */
describe("the rules of what was decided for a task", () => {
  it("each role has its own part of a brief, and the others none", () => {
    expect(briefPartOf("designer")).toBe("pictures");
    expect(briefPartOf("video")).toBe("video");
    expect(briefPartOf("web")).toBe("page");
    expect(briefPartOf("social")).toBe("posts");
    expect(briefOrNone({ posts: 8 })).toEqual({ posts: 8 });
    expect(briefOrNone({ posts: 8, mix: "sale" })).toEqual({ posts: 8, mix: "sale" });
    expect(briefPartOf("store")).toBeNull();
  });

  it("leaves out a picture that says nothing and an empty section; a brief with nothing decided is none", () => {
    expect(briefOrNone({ pictures: [shown("The tote on a shelf"), shown("  ")] })).toEqual({ pictures: [shown("The tote on a shelf")] });
    expect(briefOrNone({ page: { purpose: "Sell the gift sets", sections: ["A hero", " ", "The sets"] } })).toEqual({ page: { purpose: "Sell the gift sets", sections: ["A hero", "The sets"] } });
    // A page with sections alone, or a purpose alone, is still decided.
    expect(briefOrNone({ page: { purpose: "", sections: ["A hero"] } })).toEqual({ page: { purpose: "", sections: ["A hero"] } });
    expect(briefOrNone({ page: { purpose: "Sell", sections: [] } })).toEqual({ page: { purpose: "Sell", sections: [] } });
    const video = board([picture("a")]);
    expect(briefOrNone({ video })).toEqual({ video });

    expect(briefOrNone(null)).toBeNull();
    expect(briefOrNone(undefined)).toBeNull();
    expect(briefOrNone({})).toBeNull();
    expect(briefOrNone({ pictures: [shown("")], video: board([]), page: { purpose: " ", sections: [""] } })).toBeNull();
  });

  it("reads a brief only from an object", () => {
    expect(briefOf({ pictures: [shown("The tote")] })).toEqual({ pictures: [shown("The tote")] });
    expect(briefOf(null)).toBeNull();
    expect(briefOf("a brief")).toBeNull();
    expect(briefOf([shown("The tote")])).toBeNull();
    expect(briefOf({})).toBeNull();
  });

  it("reads a chat card's storyboard, with what is missing or unknown as its default", () => {
    const scenes = [picture("a", { line: "Steam rises" }), product(["p"])];
    expect(storyboardOf({ shape: "wide", loop: true, note: "Calm", scenes })).toEqual({ shape: "wide", loop: true, note: "Calm", scenes, sound: { music: { on: false, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: false, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } });
    expect(storyboardOf({})).toEqual({ shape: "tall", loop: false, note: "", scenes: [], sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } });
    expect(storyboardOf({ shape: "portrait", loop: "yes", note: 3, scenes: "two" })).toEqual({ shape: "tall", loop: false, note: "", scenes: [], sound: { music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } }, on: { logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } });
    // A scene of a kind it does not know is left out.
    expect(storyboardOf({ scenes: [null, { kind: "film" }, picture("a")] }).scenes).toEqual([picture("a")]);
  });

  it("says why a storyboard cannot be asked: no scene, a scene with no picture, a product scene with no photo, too many", () => {
    expect(storyboardProblem(board([]))).toBe("empty");
    expect(storyboardProblem(board([picture("a"), picture(null)]))).toBe("picture");
    expect(storyboardProblem(board([picture("a"), product([])]))).toBe("photos");
    expect(storyboardProblem(board([picture("a"), { kind: "product" }]))).toBe("photos");
    expect(storyboardProblem(board([picture("a"), product(["p"])]))).toBeNull();

    const pictures = (count: number) => Array.from({ length: count }, (_, index) => picture(`f${String(index)}`));
    const products = (count: number) => Array.from({ length: count }, () => product(["p"]));
    expect(storyboardProblem(board([...pictures(6), ...products(3)]))).toBeNull();
    expect(storyboardProblem(board(pictures(7)))).toBe("tooMany");
    expect(storyboardProblem(board(products(4)))).toBe("tooMany");
    // Too many is said before what a scene lacks.
    expect(storyboardProblem(board([...pictures(6), picture(null)]))).toBe("tooMany");
  });

  it("takes a scene that is the Designer's n-th picture only in a plan", () => {
    const planned = board([picture(null, { picture: 2 })]);
    expect(storyboardProblem(planned)).toBe("picture");
    expect(storyboardProblem(planned, false)).toBe("picture");
    expect(storyboardProblem(planned, true)).toBeNull();
    // In a plan too, a scene that names neither has no picture.
    expect(storyboardProblem(board([picture(null)]), true)).toBe("picture");
  });

  it("moves an item one place, leaves the ends where they are, and never changes the list it was given", () => {
    const items = ["a", "b", "c"];
    expect(moved(items, 0, 1)).toEqual(["b", "a", "c"]);
    expect(moved(items, 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(items, 0, -1)).toEqual(["a", "b", "c"]);
    expect(moved(items, 2, 1)).toEqual(["a", "b", "c"]);
    expect(moved(items, 5, -1)).toEqual(["a", "b", "c"]);
    expect(moved(items, 0, -1)).not.toBe(items);
    expect(items).toEqual(["a", "b", "c"]);
  });

  it("is long with more than four lines of it, or a direction of more than 240 characters", () => {
    expect(isLongBrief(null, null)).toBe(false);
    expect(isLongBrief("x".repeat(240), null)).toBe(false);
    expect(isLongBrief("x".repeat(241), null)).toBe(true);
    expect(isLongBrief(null, { pictures: [shown("1"), shown("2"), shown("3"), shown("4")] })).toBe(false);
    expect(isLongBrief(null, { pictures: [shown("1"), shown("2"), shown("3"), shown("4"), shown("5")] })).toBe(true);
    expect(isLongBrief(null, { video: board([picture("a"), picture("b"), picture("c"), picture("d"), product(["p"])]) })).toBe(true);
    // A page counts its purpose as a line, with its sections.
    expect(isLongBrief(null, { page: { purpose: "Sell", sections: ["1", "2", "3"] } })).toBe(false);
    expect(isLongBrief(null, { page: { purpose: "Sell", sections: ["1", "2", "3", "4"] } })).toBe(true);
  });
});

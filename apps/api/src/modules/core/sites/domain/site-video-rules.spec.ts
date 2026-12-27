import { premiere, videoSlots } from "@orvistra/templates";
import { askedVideos, filmAsk, videoErrorOf, stillsFor } from "./site-video-rules";

const [A, B, C] = ["00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b", "00000000-0000-4000-8000-00000000000c"];

/** docs/features/sites/fill.md, "The film" */
describe("the films a template is drawn around", () => {
  it("are asked in the template's own words, every moment from the product's photos", () => {
    for (const slot of videoSlots(premiere)) {
      const ask = filmAsk(slot, [A!, B!, C!], 2);
      expect(ask).toMatchObject({ shape: slot.plan.shape, scroll: true, note: slot.plan.note, sound: { music: { on: false }, voice: { on: false } }, on: { logo: false, end: { on: false } } });
      expect(ask.scenes).toEqual(slot.plan.scenes.map((line) => ({ kind: "product", photos: [A, B], line })));
    }
  });

  it("reads a run's kept films by their shape, and a reason it does not know as failed", () => {
    expect(askedVideos([{ path: "home.film.video", taskId: A }, { path: 3 }, null])).toEqual([{ path: "home.film.video", taskId: A }]);
    expect(askedVideos(null)).toEqual([]);
    expect(videoErrorOf("photo_missing")).toBe("photo_missing");
    expect(videoErrorOf("else")).toBe("failed");
  });
});

describe("stillsFor", () => {
  const slots = [{ plan: { shape: "wide" as const, scroll: true, scenes: [], note: "", still: "home.hero.picture" } }];
  it("puts the first photo picked in the film's place, and leaves a picture that is there", () => {
    expect(stillsFor(slots, ["a", "b"], () => false)).toEqual({ "home.hero.picture": "a" });
    expect(stillsFor(slots, ["a"], () => true)).toEqual({});
    expect(stillsFor(slots, [], () => false)).toEqual({});
  });
});

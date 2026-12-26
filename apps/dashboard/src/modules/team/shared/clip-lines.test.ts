import { describe, expect, it } from "vitest";
import { clipLines, sceneLines } from "./clip-lines";

/** docs/features/videos.md, Making it */
describe("a video draft's lines", () => {
  it("reads one line per clip from under its heading, in order", () => {
    expect(clipLines("### Clip 1\nSteam rises from the cup. A slow push in.\n\n### Clip 2\nThe ribbon stirs.\nThe camera stays still.")).toEqual([
      { n: 1, line: "Steam rises from the cup. A slow push in." },
      { n: 2, line: "The ribbon stirs. The camera stays still." },
    ]);
  });

  it("takes Windows line ends and a heading written loosely, and numbers a heading that has none", () => {
    expect(clipLines("## clip 1:\r\nA pan.\r\n### Clip\r\nA tilt.")).toEqual([{ n: 1, line: "A pan." }, { n: 2, line: "A tilt." }]);
  });

  it("leaves out what stands before the first clip, and a clip with nothing under it", () => {
    expect(clipLines("A note for you.\n### Clip 1\n\n### Clip 2\nA pull back.")).toEqual([{ n: 2, line: "A pull back." }]);
  });

  it("gives nothing for a text with no clip heading", () => {
    expect(clipLines("")).toEqual([]);
    expect(clipLines("A blue banner")).toEqual([]);
  });
});

/** docs/features/videos.md, A product scene */
describe("a product scene's draft read into its scenes", () => {
  it("reads each scene's still and movement, in the shape the API writes them", () => {
    expect(sceneLines("### Scene 1\nStill: On a marble counter.\nMovement: A slow push in.\n\n### Scene 2\nStill: On an oak shelf.\nMovement: A still camera.")).toEqual([
      { n: 1, still: "On a marble counter.", movement: "A slow push in." },
      { n: 2, still: "On an oak shelf.", movement: "A still camera." },
    ]);
    expect(sceneLines("### Scene 1\r\nStill: On a counter,\r\nby a window.\r\nMovement: A slow turn.")).toEqual([{ n: 1, still: "On a counter, by a window.", movement: "A slow turn." }]);
  });

  it("gives nothing for a text that is not scenes, so it is shown as written", () => {
    expect(sceneLines("### Clip 1\nSteam rises.")).toEqual([]);
    expect(sceneLines("Just words.")).toEqual([]);
    expect(sceneLines("### Scene 1\n\n### Scene 2\nMovement: A slow turn.")).toEqual([{ n: 2, still: "", movement: "A slow turn." }]);
  });
});

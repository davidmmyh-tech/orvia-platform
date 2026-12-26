import { describe, expect, it } from "vitest";
import { videoLength } from "./video-rules";

describe("a video's length", () => {
  it("is written as minutes and seconds, and not at all when it is not known", () => {
    expect(videoLength(10_000)).toBe("0:10");
    expect(videoLength(5_400)).toBe("0:05");
    expect(videoLength(65_000)).toBe("1:05");
    expect(videoLength(600_000)).toBe("10:00");
    expect(videoLength(0)).toBe("0:00");
    for (const unknown of [null, undefined, Number.NaN, -1]) expect(videoLength(unknown)).toBeNull();
  });
});

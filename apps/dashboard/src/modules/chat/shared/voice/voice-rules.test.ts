import { describe, expect, it } from "vitest";
import { clockText, HEARD_LEVEL, levelOf, recordingType, withSpoken } from "./voice-rules";

describe("voice rules", () => {
  it("records in the first kind the browser knows, else its own", () => {
    expect(recordingType(() => true)).toBe("audio/webm;codecs=opus");
    expect(recordingType((type) => type === "audio/mp4")).toBe("audio/mp4");
    expect(recordingType(() => false)).toBeUndefined();
  });
  it("shows how long it has recorded", () => expect([0, 9, 75, 120].map(clockText)).toEqual(["0:00", "0:09", "1:15", "2:00"]));
  it("tells a voice from a quiet room", () => {
    const wave = (height: number) => Uint8Array.from({ length: 512 }, (_, n) => 128 + Math.round(Math.sin(n / 5) * height));
    expect(levelOf(new Uint8Array(0))).toBe(0);
    expect(levelOf(wave(0))).toBe(0);
    expect(levelOf(wave(1))).toBeLessThan(HEARD_LEVEL);
    expect(levelOf(wave(20))).toBeGreaterThan(HEARD_LEVEL);
    expect(levelOf(wave(120))).toBe(1);
  });
  it("adds what was said after what is written", () => {
    expect(withSpoken("  ", "hello")).toBe("hello");
    expect(withSpoken("Three posts, ", "about the bags")).toBe("Three posts, about the bags");
  });
});

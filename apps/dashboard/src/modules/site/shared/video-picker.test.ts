import { describe, expect, it } from "vitest";
import { fitsShape } from "./video-picker";

describe("fitsShape", () => {
  it("offers a place only the videos of its own shape, and any where it names none", () => {
    const [tall, wide, square] = [{ width: 720, height: 1280 }, { width: 1600, height: 900 }, { width: 960, height: 960 }];
    expect([tall, wide, square].map((file) => fitsShape(file, "wide"))).toEqual([false, true, false]);
    expect([tall, wide, square].map((file) => fitsShape(file, "tall"))).toEqual([true, false, false]);
    expect([tall, wide, square].every((file) => fitsShape(file, undefined))).toBe(true);
    expect(fitsShape({ width: null, height: null }, "wide")).toBe(true);
  });
});

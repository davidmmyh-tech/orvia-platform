import { describe, expect, it } from "vitest";
import { filmTime, reelFocus, reelOffset, sceneProgress, settle, stepValues, within } from "./scene-math.ts";

/** .claude/skills/templates/motion.md, "Scroll scenes" */
describe("a scroll scene's arithmetic", () => {
  it("runs from 0 when the scene's top meets the screen's to 1 when its inside unpins", () => {
    expect(sceneProgress(0, 4000, 1000)).toBe(0);
    expect(sceneProgress(-1500, 4000, 1000)).toBe(0.5);
    expect(sceneProgress(-3000, 4000, 1000)).toBe(1);
    // Before it and after it, it holds.
    expect(sceneProgress(400, 4000, 1000)).toBe(0);
    expect(sceneProgress(-9000, 4000, 1000)).toBe(1);
    // A scene no taller than the screen never divides by nothing.
    expect(Number.isFinite(sceneProgress(-10, 800, 1000))).toBe(true);
  });

  it("plays each step inside its own window, settling, and holds it after", () => {
    expect(within(0.1, [0.2, 0.6])).toBe(0);
    expect(within(0.4, [0.2, 0.6])).toBeCloseTo(0.5);
    expect(within(0.9, [0.2, 0.6])).toBe(1);
    expect(settle(0)).toBe(0);
    expect(settle(1)).toBe(1);
    expect(settle(0.5)).toBeGreaterThan(0.5);
    expect(stepValues(0.4, { rise: [0.2, 0.6] })).toEqual([
      ["--p", "0.4"],
      ["--rise", "0.875"],
    ]);
  });

  it("stands a film where the scroll is: its first picture before its window, its last a hair before the end", () => {
    expect(filmTime(0, [0.1, 0.9], 9)).toBe(0);
    expect(filmTime(0.5, [0.1, 0.9], 9)).toBeCloseTo(4.475);
    expect(filmTime(1, [0.1, 0.9], 9)).toBeCloseTo(8.95);
    // Not read yet.
    expect(filmTime(0.5, [0, 1], 0)).toBe(0);
  });

  it("moves a reel the reading direction, only as far as it overflows", () => {
    expect(reelOffset(1, 3000, 1000, false)).toBe(-2000);
    expect(reelOffset(1, 3000, 1000, true)).toBe(2000);
    expect(reelOffset(0.5, 3000, 1000, false)).toBe(-1000);
    // A row that fits its box stays still.
    expect(Math.abs(reelOffset(1, 800, 1000, false))).toBe(0);
  });

  it("dims a reel's item by how far it is from the middle", () => {
    expect(reelFocus(500, 500, 1000)).toEqual({ off: 0, dim: 0 });
    expect(reelFocus(750, 500, 1000).dim).toBeCloseTo(0.4);
    expect(reelFocus(0, 500, 1000)).toEqual({ off: -0.5, dim: 0.8 });
    expect(reelFocus(2000, 500, 1000).dim).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { cameraFor, DESK_PAUSE, deskAt, extentOf, layoutOf, LOOKS, lookOf, pathOf, poseAt, roundSeconds, WALK_SPEED } from "./room-rules";

const WIDE = 2;
const NARROW = 0.5;

describe("room rules", () => {
  it("stands the desks in one centred row on a wide page", () => {
    const layout = layoutOf(4, WIDE);
    expect(layout).toMatchObject({ columns: 4, rows: 1 });
    expect([0, 1, 2, 3].map((index) => deskAt(index, layout)[0])).toEqual([-4.95, -1.65, 1.65, 4.95].map((x) => expect.closeTo(x, 5)));
    expect(new Set([0, 1, 2, 3].map((index) => deskAt(index, layout)[1])).size).toBe(1);
    expect(deskAt(0, layoutOf(1, WIDE))[0]).toBe(0);
    // A larger team stands closer, so the row is never wider than the room.
    const six = layoutOf(6, WIDE);
    expect(deskAt(5, six)[0] - deskAt(0, six)[0]).toBeCloseTo(12, 5);
  });

  it("stands them in two columns on a narrow page, back to front", () => {
    const layout = layoutOf(5, NARROW);
    expect(layout).toMatchObject({ columns: 2, rows: 3 });
    const desks = [0, 1, 2, 3, 4].map((index) => deskAt(index, layout));
    expect(desks[0]![0]).toBe(-desks[1]![0]);
    expect(desks[2]![1]).toBeGreaterThan(desks[0]![1]);
    expect(desks[4]![1]).toBeGreaterThan(desks[2]![1]);
    // Two people fit side by side on any page.
    expect(layoutOf(2, NARROW)).toMatchObject({ columns: 2, rows: 1 });
  });

  it("gives each person a loop that starts at their desk and stays on the floor", () => {
    for (const aspect of [WIDE, NARROW]) {
      for (const count of [1, 4, 5]) {
        const layout = layoutOf(count, aspect);
        const { halfWidth, back, front } = extentOf(layout);
        for (let index = 0; index < count; index += 1) {
          const path = pathOf(index, layout);
          expect(path[0]![0]).toBe(deskAt(index, layout)[0]);
          for (const [x, z] of path) {
            expect(Math.abs(x)).toBeLessThanOrEqual(halfWidth);
            expect(z).toBeGreaterThan(back);
            expect(z).toBeLessThan(front);
          }
        }
      }
    }
    // In a row, no two walk at the same depth.
    expect(new Set([0, 1, 2, 3].map((index) => pathOf(index, layoutOf(4, WIDE))[1]![1])).size).toBe(4);
  });

  it("keeps a person at the desk, facing it, for the pause; then walks the loop and comes back", () => {
    const path = [[0, 0], [0, 3], [4, 3]] as const;
    expect(roundSeconds(path, 1, 5)).toBe(5 + 3 + 4 + 5);
    expect(poseAt(path, 0, 1, 5)).toEqual({ x: 0, z: 0, heading: Math.PI, moving: false });
    expect(poseAt(path, 4.9, 1, 5).moving).toBe(false);
    // One second into the first stretch: a metre towards the front, facing it.
    expect(poseAt(path, 6, 1, 5)).toEqual({ x: 0, z: 1, heading: 0, moving: true });
    // On the second stretch: walking to the right.
    expect(poseAt(path, 5 + 3 + 2, 1, 5)).toMatchObject({ x: 2, z: 3, heading: Math.PI / 2, moving: true });
    // The round starts again.
    expect(poseAt(path, 17 + 6, 1, 5)).toEqual(poseAt(path, 6, 1, 5));
    expect(poseAt(path, -11, 1, 5)).toEqual(poseAt(path, 6, 1, 5));
  });

  it("stands still with nowhere to walk", () => {
    expect(poseAt([[2, -1]], 99)).toEqual({ x: 2, z: -1, heading: Math.PI, moving: false });
    expect(roundSeconds(pathOf(0, layoutOf(4, WIDE)))).toBeGreaterThan(DESK_PAUSE + 2 / WALK_SPEED);
  });

  it("moves the camera back until the whole room is in view, and looks at its middle", () => {
    const row = layoutOf(4, WIDE);
    const wide = cameraFor(row, 3);
    const square = cameraFor(row, 1.2);
    expect(square.position[2]).toBeGreaterThan(wide.position[2]);
    expect(square.position[1]).toBeGreaterThan(wide.position[1]);
    const { back, front } = extentOf(row);
    expect(wide.target).toEqual([0, 0.9, (back + front) / 2]);
    // Never closer than a person's length, never out of the building.
    expect(cameraFor(layoutOf(1, 3), 3).position[1]).toBeGreaterThanOrEqual(9 * 0.56);
    expect(cameraFor(row, 0.01).position[1]).toBeLessThanOrEqual(48 * 0.56);
  });

  it("gives each person a look, and starts over past the last", () => {
    expect(lookOf(0)).toBe(LOOKS[0]);
    expect(lookOf(LOOKS.length + 1)).toBe(LOOKS[1]);
  });
});

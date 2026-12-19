/**
 * The team room's layout and motion (team-roles.md, The room): where each role's desk stands,
 * the loop each person walks, and where a person is at a moment. Pure, so each rule is tested
 * alone; nothing here draws.
 */

/** A place on the floor: x (left to right) and z (back to front), in metres. */
export type Point = readonly [number, number];

export interface Pose {
  x: number;
  z: number;
  /** Where the person faces, as a turn around the vertical axis (0 looks to the front of the room). */
  heading: number;
  /** Walking, so the arms and legs swing. */
  moving: boolean;
}

/** The most room between two desks in a row; a larger team stands closer. */
const DESK_GAP = 3.3;
/** The widest a row of desks may be. */
const ROW_WIDTH = 12;
/** Between two rows of desks, and between the two columns of a narrow room. */
const ROW_GAP = 3.6;
const COLUMN_GAP = 3.4;
/** A person stands this far in front of their desk. */
const SEAT_OFFSET = 0.95;
/** Metres a second, and the seconds spent at the desk each round. */
export const WALK_SPEED = 0.9;
export const DESK_PAUSE = 7;
/** At the desk a person faces it: the back of the room. */
const FACING_DESK = Math.PI;

/**
 * How the desks stand for a team of `count` on a page of a given shape: one row on a wide page,
 * two columns on a narrow one (a phone), so people stay large enough to choose.
 */
export interface Layout {
  count: number;
  columns: number;
  rows: number;
  /** Metres between desks, across and front to back. */
  gapX: number;
  gapZ: number;
}
/** `aspect` is the page's width over its height. */
export function layoutOf(count: number, aspect: number): Layout {
  const wide = aspect >= 1.1 || count <= 2;
  const columns = Math.max(1, wide ? count : 2);
  return { count, columns, rows: Math.max(1, Math.ceil(count / columns)), gapX: wide ? Math.min(DESK_GAP, ROW_WIDTH / Math.max(count - 1, 1)) : COLUMN_GAP, gapZ: ROW_GAP };
}

/** Where desk `index` stands: the rows run from the back of the room to the front, centred on its middle. */
export function deskAt(index: number, layout: Layout): Point {
  const column = index % layout.columns;
  const row = Math.floor(index / layout.columns);
  // One row sits towards the back, leaving the floor in front of it to walk on.
  const back = layout.rows === 1 ? -2.4 : -((layout.rows - 1) * layout.gapZ) / 2 - 0.8;
  return [(column - (layout.columns - 1) / 2) * layout.gapX, back + row * layout.gapZ];
}

/** How far the room reaches from its middle, across and to the back and front: the floor people use, with a margin. */
export function extentOf(layout: Layout): { halfWidth: number; back: number; front: number } {
  const first = deskAt(0, layout);
  const last = deskAt(Math.max(layout.count - 1, 0), layout);
  return { halfWidth: ((layout.columns - 1) * layout.gapX) / 2 + 2.2, back: first[1] - 1.6, front: last[1] + (layout.rows === 1 ? 6.4 : 2.8) };
}

/** The camera's vertical angle of view, in degrees. */
export const CAMERA_FOV = 31;
/** The camera looks down from the front: this much up and back for each metre of distance. */
const CAMERA_UP = 0.56;
const CAMERA_BACK = 0.83;
/**
 * Where the camera stands and what it looks at, so the whole room is in view whatever the shape
 * of the page: a narrow page, or a deeper room, needs more distance.
 */
export function cameraFor(layout: Layout, aspect: number): { position: [number, number, number]; target: [number, number, number] } {
  const { halfWidth, back, front } = extentOf(layout);
  const middle = (back + front) / 2;
  const halfV = Math.tan((CAMERA_FOV * Math.PI) / 360);
  // The front of the floor is nearer the camera than its middle, so it takes more of the page: the distance allows for it.
  const nearer = ((front - back) / 4) * CAMERA_BACK;
  const across = halfWidth / (halfV * Math.max(aspect, 0.3)) + nearer;
  // Seen from above at this slope, the floor's depth takes about half its length on the page; people add their height.
  const deep = (((front - back) / 2) * CAMERA_UP + 1.4) / halfV + nearer;
  const distance = Math.min(48, Math.max(9, across, deep));
  return { position: [0, distance * CAMERA_UP, middle + distance * CAMERA_BACK], target: [0, 0.9, middle] };
}

/**
 * The loop person `index` walks. In one row: from the desk to the open floor, across towards a
 * colleague's side, and back, each at their own depth so two never share a line. In a narrow
 * room: a short loop in front of their own desk, towards the middle.
 */
export function pathOf(index: number, layout: Layout): Point[] {
  const [x, z] = deskAt(index, layout);
  const seat: Point = [x, z + SEAT_OFFSET];
  if (layout.rows > 1) {
    const side = x < 0 ? 1 : x > 0 ? -1 : index % 2 === 0 ? 1 : -1;
    return [seat, [x, z + 1.7], [x + side * 1.1, z + 2.1], [x + side * 0.6, z + 1.4]];
  }
  const { count } = layout;
  // Neighbours get lanes far apart: the even desks take the near lanes, the odd ones the far.
  const rank = index % 2 === 0 ? index / 2 : Math.ceil(count / 2) + (index - 1) / 2;
  const lane = 0.4 + rank * (2.6 / Math.max(count - 1, 1));
  const reach = (index % 2 === 0 ? 1 : -1) * Math.min(layout.gapX * 1.4, extentOf(layout).halfWidth - 0.6 - Math.abs(x));
  return [seat, [x, lane], [x + reach, lane + 0.5], [x + reach * 0.4, lane - 0.3]];
}

/** How long one round of `path` takes, pause included. */
export function roundSeconds(path: readonly Point[], speed = WALK_SPEED, pause = DESK_PAUSE): number {
  let length = 0;
  for (let i = 0; i < path.length; i += 1) length += distance(path[i]!, path[(i + 1) % path.length]!);
  return pause + length / speed;
}

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * Where a person walking `path` is at second `t`: at the desk (the first point) for the pause,
 * then along the loop and back. With one point, or no time passing, they stand at the desk.
 */
export function poseAt(path: readonly Point[], t: number, speed = WALK_SPEED, pause = DESK_PAUSE): Pose {
  const [x, z] = path[0]!;
  const atDesk: Pose = { x, z, heading: FACING_DESK, moving: false };
  if (path.length < 2) return atDesk;
  const total = roundSeconds(path, speed, pause);
  let left = (((t % total) + total) % total) - pause;
  if (left < 0) return atDesk;
  for (let i = 0; i < path.length; i += 1) {
    const from = path[i]!;
    const to = path[(i + 1) % path.length]!;
    const seconds = distance(from, to) / speed;
    if (left <= seconds && seconds > 0) {
      const part = left / seconds;
      return { x: from[0] + (to[0] - from[0]) * part, z: from[1] + (to[1] - from[1]) * part, heading: Math.atan2(to[0] - from[0], to[1] - from[1]), moving: true };
    }
    left -= seconds;
  }
  return atDesk;
}

/**
 * How each person looks, by their place in the team: skin, hair and its cut. These are people's
 * natural tones, not brand colours (the identity has none for people); the shirt is the role's
 * own colour from @orvistra/brand.
 */
export interface Look {
  skin: string;
  hair: string;
  /** `short`: a cap of hair. `long`: hair to the shoulders. `bun`: short with a bun. */
  cut: "short" | "long" | "bun";
  /** 1 is 1.75 m. */
  height: number;
}
export const LOOKS: readonly Look[] = [
  { skin: "#e8b990", hair: "#2b1d16", cut: "short", height: 1.02 },
  { skin: "#c68b5e", hair: "#1c1512", cut: "long", height: 0.96 },
  { skin: "#f1c9a5", hair: "#7a4a25", cut: "bun", height: 0.94 },
  { skin: "#8d5a3b", hair: "#15100e", cut: "short", height: 1 },
  { skin: "#dba77d", hair: "#4a3020", cut: "long", height: 0.98 },
];
export const lookOf = (index: number): Look => LOOKS[index % LOOKS.length]!;

/**
 * The arithmetic of a scroll scene (.claude/skills/templates/motion.md, "Scroll scenes"): pure, so
 * the client component that writes it each frame stays a thin loop and this is tested alone.
 */

/** A step of a scene: the window of its progress (0–1) in which it plays. */
export type SceneWindow = readonly [from: number, to: number];

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Where `p` is inside a window, 0 before it and 1 after it. */
export const within = (p: number, [from, to]: SceneWindow): number => clamp01((p - from) / (to - from));

/** Fast at first, then settling: the curve every step of a scene plays on. */
export const settle = (t: number): number => 1 - (1 - t) ** 3;

/**
 * A pinned scene's progress: 0 when its top meets the top of the screen, 1 when its sticky inside
 * is about to leave. `top` and `height` are the scene's box as the browser measures it.
 */
export function sceneProgress(top: number, height: number, viewport: number): number {
  return clamp01(-top / Math.max(1, height - viewport));
}

/** Each step's value at progress `p`, settled, as the CSS variables the template's markup reads (`--name`). */
export function stepValues(p: number, steps: Readonly<Record<string, SceneWindow>>): Array<[`--${string}`, string]> {
  return [["--p", round(p)], ...Object.entries(steps).map(([name, window]) => [`--${name}`, round(settle(within(p, window)))] as [`--${string}`, string])];
}

/**
 * How far a reel's row is moved sideways, in pixels, for its share `k` (0–1) of the way: the
 * row's overflow past its box, toward the start in a left-to-right page and toward the end in a
 * right-to-left one, so it always travels the reading direction.
 */
export function reelOffset(k: number, rowWidth: number, boxWidth: number, rtl: boolean): number {
  const travel = Math.max(0, rowWidth - boxWidth);
  return (rtl ? 1 : -1) * clamp01(k) * travel;
}

/**
 * How far one of a reel's items is from where the eye rests (the middle of the reel's box), as a
 * share of the box: signed (for a picture drifting against its frame) and as the 0–1 amount it is
 * dimmed by.
 */
export function reelFocus(itemCenter: number, boxCenter: number, boxWidth: number): { off: number; dim: number } {
  const off = (itemCenter - boxCenter) / Math.max(1, boxWidth);
  return { off, dim: clamp01(Math.abs(off) * 1.6) };
}

/** A number as a CSS variable takes it: four places, so a frame that moves nothing writes nothing new. */
const round = (value: number): string => String(Math.round(value * 10_000) / 10_000);

/**
 * Where a film played by the scroll stands, in seconds, at progress `p`: its first picture before
 * the window, its last after it. Kept a hair before the end, where some browsers show nothing.
 */
export function filmTime(p: number, window: SceneWindow, duration: number): number {
  return within(p, window) * Math.max(0, duration - 0.05);
}

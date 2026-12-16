import type { SVGProps } from "react";

export const brand = {
  name: "Orvia",
  nameAr: "أورفيا",
  tagline: "Hire your marketing team in minutes.",
  taglineAr: "وظّف فريق التسويق الخاص بك في دقائق.",
} as const;

/** The agents, in the design's order. Colors are the design's agent colors; the Product designer wears the Analyst's (decided 2026-12-15: the Analyst is not a role of the team). */
export const agents = [
  { id: "strategist", name: "Strategist", color: "#2F5BFF" },
  { id: "copywriter", name: "Copywriter", color: "#A87300" },
  { id: "designer", name: "Designer", color: "#0E8A75" },
  { id: "web-builder", name: "Web builder", color: "#C7366B" },
  { id: "social", name: "Social manager", color: "#2563C9" },
  { id: "analyst", name: "Analyst", color: "#7A4FD6" },
  { id: "product", name: "Product designer", color: "#7A4FD6" },
] as const;

export type AgentId = (typeof agents)[number]["id"];

const RING_PATH = "M19.05 9.43A7.5 7.5 0 1 1 14.57 4.95";

/**
 * The Orvia mark: a ring (your team) with a yellow dot (the conductor).
 * Colors are set by the caller, so the mark works on light and dark grounds.
 */
export function LogoMark({
  ring = "currentColor",
  dot = "#FFC83D",
  title = "Orvia",
  dotRadius = 1.6,
  ringClassName,
  dotClassName,
  ...props
}: SVGProps<SVGSVGElement> & {
  ring?: string;
  dot?: string;
  title?: string;
  dotRadius?: number;
  /** Classes on the ring and the dot, for motion (the loader). Never for color or shape. */
  ringClassName?: string;
  dotClassName?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={ring}
      strokeWidth={2.6}
      strokeLinecap="round"
      role="img"
      aria-label={title}
      {...props}
    >
      {/* pathLength 1: a dash pattern can draw the ring in and out whatever its size. */}
      <path d={RING_PATH} pathLength={1} className={ringClassName} />
      <circle cx={17.3} cy={6.7} r={dotRadius} fill={dot} stroke="none" className={dotClassName} />
    </svg>
  );
}

/**
 * The mark on its tile, as the identity shows it on light and dark grounds: a deep blue
 * tile, white ring, yellow dot. Size is the tile's side in px; radius and mark scale with it
 * (32px tile: 10px radius, as in the app header; 72px: 20px). Pass decorative when the name
 * is written next to it, so screen readers do not read it twice.
 */
export function LogoTile({
  size = 32,
  title = "Orvia",
  decorative = false,
  ringClassName,
  dotClassName,
}: {
  size?: number;
  title?: string;
  decorative?: boolean;
  /** Passed to LogoMark: motion only. */
  ringClassName?: string;
  dotClassName?: string;
}) {
  const mark = Math.round(size * 0.58);
  // Small tiles draw a heavier ring and a bigger dot, as the identity's icon sizes do.
  const [strokeWidth, dotRadius] = size <= 24 ? [3.2, 2] : size <= 48 ? [2.8, 1.8] : [2.6, 1.6];
  return (
    <span
      aria-hidden={decorative || undefined}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.29),
        background: "#1E40D6",
        display: "inline-grid",
        placeItems: "center",
        flex: "none",
      }}
    >
      <LogoMark ring="#FFFFFF" dot="#FFC83D" title={title} width={mark} height={mark} strokeWidth={strokeWidth} dotRadius={dotRadius} ringClassName={ringClassName} dotClassName={dotClassName} />
    </span>
  );
}

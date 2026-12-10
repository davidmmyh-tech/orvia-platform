import type { SVGProps } from "react";

export const brand = {
  name: "Orvia",
  nameAr: "أورفيا",
  tagline: "Hire your marketing team in minutes.",
  taglineAr: "وظّف فريق التسويق الخاص بك في دقائق.",
} as const;

/** The six agents, in the design's order. Colors are the design's agent colors. */
export const agents = [
  { id: "strategist", name: "Strategist", color: "#2F5BFF" },
  { id: "copywriter", name: "Copywriter", color: "#A87300" },
  { id: "designer", name: "Designer", color: "#0E8A75" },
  { id: "web-builder", name: "Web builder", color: "#C7366B" },
  { id: "social", name: "Social manager", color: "#2563C9" },
  { id: "analyst", name: "Analyst", color: "#7A4FD6" },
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
  ...props
}: SVGProps<SVGSVGElement> & { ring?: string; dot?: string; title?: string }) {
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
      <path d={RING_PATH} />
      <circle cx={17.3} cy={6.7} r={1.6} fill={dot} stroke="none" />
    </svg>
  );
}

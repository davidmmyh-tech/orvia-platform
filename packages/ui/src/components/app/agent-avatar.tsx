import { type AgentId, agents } from "@orvistra/brand";

/** Agent avatar shapes, by agent id. Colors come from @orvistra/brand. */
const shapes: Record<AgentId, string> = {
  chat: "M12 3l9 16H3z",
  copywriter: "M5 5h14v14H5z",
  designer: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  web: "M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5L2 9h7z",
  social: "M4 12a8 8 0 0 1 16 0v8H4z",
  analyst: "M3 20V10l5-6 5 6 5-6 3 4v12z",
  // A box seen from its corner.
  product: "M12 2l9 5v10l-9 5-9-5V7z",
  // A price tag.
  store: "M3 5h10l8 7-8 7H3z",
  // A video camera.
  video: "M3 6h12v12H3zM16.5 10.5L21 7.5v9l-4.5-3z",
};

/** An agent's tile: its color with its white shape. Decorative: the agent's name is always written next to it. */
export function AgentAvatar({ id, size }: { id: AgentId; size: number }) {
  const color = agents.find((agent) => agent.id === id)!.color;
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-xl"
      style={{ width: size, height: size, backgroundColor: color }}
    >
      <svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="#FFFFFF">
        <path d={shapes[id]} />
      </svg>
    </span>
  );
}

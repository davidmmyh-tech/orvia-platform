import type { Lines, RenewalListBody } from "../../shared/billing.service";

/** One tick of the renewal list: a workspace, or its website. */
export type Tick = { workspaceId: string; keep: boolean; keepWebsite: boolean };

/** The lines with one tick changed, as the list reads before the API answers. Totals follow when it does. Pure. */
export function applyTick(lines: Lines, tick: Tick): Lines {
  if (!lines.renewal) return lines;
  return {
    ...lines,
    renewal: {
      ...lines.renewal,
      workspaces: lines.renewal.workspaces.map((w) =>
        w.id === tick.workspaceId ? { ...w, keep: tick.keep, keepWebsite: tick.keepWebsite } : w,
      ),
    },
  };
}

/** The request that keeps or stops the free slots of one kind and leaves the other kind as it is. Pure. */
export function freeSlotsBody(
  lines: Lines,
  feature: "workspaces" | "websites",
  renew: boolean,
): RenewalListBody {
  const slots = lines.renewal?.slots;
  const now = (kind: "workspaces" | "websites") => slots?.[kind].freeRenewing ?? 0;
  const asked = renew ? (slots?.[feature].free ?? 0) : 0;
  return {
    workspaces: [],
    freeSlots: {
      workspaces: feature === "workspaces" ? asked : now("workspaces"),
      websites: feature === "websites" ? asked : now("websites"),
    },
  };
}

/** Whether there is anything to show: a slot, a locked workspace, a renewal, or something to buy or to explain. Pure. */
export function hasLines(lines: Lines): boolean {
  return (
    lines.slots.length > 0 ||
    lines.locked.length > 0 ||
    lines.renewal !== null ||
    lines.offers.some((offer) => offer.unavailable !== "no_subscription")
  );
}

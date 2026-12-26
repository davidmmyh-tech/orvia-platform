import type { ChosenPlan } from "@/lib/chosen-plan";
import type { BillingPeriod, ChangeChoice, Lines, PublicPackages, Subscription } from "../../shared/billing.service";

/** A live plan as the owner wants it: the package and period of the next one, and the whole number of each extra. */
export type PlanPick = {
  packageId: string;
  period: BillingPeriod;
  workspaces: number;
  websites: number;
  /** Extra monthly credits from the next period, in blocks, as the API sells them. */
  aiCredits: number;
};

/** The plan as it stands: what it renews into, the places paid for now, and the credits of the next period. Pure. */
export function savedPick(subscription: Subscription, lines: Lines): PlanPick {
  const next = subscription.scheduledChange ?? subscription;
  const held = (feature: "workspaces" | "websites") => lines.slots.filter((slot) => slot.feature === feature).length;
  return { packageId: next.package.id, period: next.period, workspaces: held("workspaces"), websites: held("websites"), aiCredits: lines.credits?.next ?? 0 };
}

/**
 * The plan as it stands with what the owner picked over it. Places never go below those already
 * paid for: one is given up by its workspace's name, not by a number. Pure.
 */
export const pickOver = (saved: PlanPick, picked: Partial<PlanPick>): PlanPick => ({
  ...saved,
  ...picked,
  workspaces: Math.max(saved.workspaces, picked.workspaces ?? 0),
  websites: Math.max(saved.websites, picked.websites ?? 0),
});

/** What a choice brought from the landing asks of a live plan; nothing when its package is not on sale for that period. Pure. */
export function pickFrom(chosen: ChosenPlan | undefined, packages: PublicPackages["packages"]): Partial<PlanPick> {
  const pkg = chosen && packages.find((each) => each.key === chosen.packageKey && each.prices.some((price) => price.period === chosen.period));
  if (!chosen || !pkg) return {};
  return {
    packageId: pkg.id,
    period: chosen.period,
    ...(chosen.workspaces ? { workspaces: chosen.workspaces } : {}),
    ...(chosen.websites ? { websites: chosen.websites } : {}),
    ...(chosen.creditBlocks ? { aiCredits: chosen.creditBlocks } : {}),
  };
}

/** What has to be saved or bought to get from one to the other. Pure. */
export function changesOf(saved: PlanPick, pick: PlanPick) {
  const terms = pick.packageId !== saved.packageId || pick.period !== saved.period;
  const credits = pick.aiCredits !== saved.aiCredits;
  const buys = { workspaces: pick.workspaces - saved.workspaces, websites: pick.websites - saved.websites };
  return { terms, credits, buys, buying: buys.workspaces + buys.websites > 0, any: terms || credits || buys.workspaces + buys.websites > 0 };
}

/** The question for the API: only what differs, so what is not on sale any more is not asked for again. Pure. */
export function quoteBody(saved: PlanPick, pick: PlanPick): ChangeChoice {
  const { terms, credits, buys } = changesOf(saved, pick);
  return {
    ...(terms ? { packageId: pick.packageId, period: pick.period } : {}),
    ...(credits ? { aiCredits: pick.aiCredits } : {}),
    ...(buys.workspaces > 0 ? { workspaces: buys.workspaces } : {}),
    ...(buys.websites > 0 ? { websites: buys.websites } : {}),
  };
}

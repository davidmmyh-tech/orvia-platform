import type { ChosenPlan } from "@/lib/chosen-plan";
import type {
  PublicPackages,
  SubscriptionChoice,
  SubscriptionQuote,
} from "../../shared/billing.service";

/** What an owner can add to a plan: places for workspaces and websites, and extra monthly credits. */
export const EXTRA_FEATURES = ["workspaces", "websites", "aiCredits"] as const;
export type ExtraFeature = (typeof EXTRA_FEATURES)[number];

/** How many of each are added to the plan. Credits are counted in blocks, as the API sells them. */
export type Extras = Record<ExtraFeature, number>;

type Offered = PublicPackages["packages"][number]["extras"];

/** The extras a choice carries, only as far as this package offers them and never past the most it sells. Pure. */
export const extrasOf = (offered: Offered, chosen: ChosenPlan): Extras => {
  const kept = (count: number | undefined, offer: { max: number } | null) =>
    offer ? Math.min(count ?? 0, offer.max) : 0;
  return {
    workspaces: kept(chosen.workspaces, offered.workspaces),
    websites: kept(chosen.websites, offered.websites),
    aiCredits: kept(chosen.creditBlocks, offered.aiCredits),
  };
};

/** A choice as it travels in the address and is kept for later: the package, the period and the extras. Pure. */
export const chosenOf = (packageKey: string, period: ChosenPlan["period"], extras: Extras): ChosenPlan => ({
  packageKey,
  period,
  workspaces: extras.workspaces,
  websites: extras.websites,
  creditBlocks: extras.aiCredits,
});

/** The request for a package, a period and the extras. Nothing extra is sent when none was chosen. Pure. */
export function choiceOf(
  packageId: string,
  period: SubscriptionChoice["period"],
  extras: Extras,
  /** The workspaces to keep first; null: the oldest. */
  keep: string[] | null,
): SubscriptionChoice {
  return {
    packageId,
    period,
    ...(EXTRA_FEATURES.some((feature) => extras[feature] > 0) ? { lines: extras } : {}),
    ...(keep ? { keepWorkspaceIds: keep } : {}),
  };
}

/** What a quote's lines of one kind come to, as the API priced each. Pure. */
export const amountOf = (lines: SubscriptionQuote["lines"], feature: ExtraFeature): number =>
  lines.reduce((sum, line) => (line.feature === feature ? sum + line.amount : sum), 0);

/**
 * The workspaces to keep after ticking or unticking one: those the quote says stay, with this one
 * added or taken out. The API decides who really stays (kept first, then the oldest). Pure.
 */
export function keepAfter(quote: SubscriptionQuote, workspaceId: string, keep: boolean): string[] {
  const staying = quote.workspaces.filter((w) => w.stays && w.id !== workspaceId).map((w) => w.id);
  return keep ? [...staying, workspaceId] : staying;
}

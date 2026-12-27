import { z } from "zod";
import type { GivePlanBody, PlanChoice, PublicPackage } from "../../shared/billing.service";

/** Pure rules, the same as the API's (GivePlanDto): a reason always, a message to the owner if any. */
export const givePlanSchema = z.object({
  reason: z.string().trim().min(3, { error: "Write at least 3 characters." }).max(500, { error: "validation.tooLong" }),
  message: z.string().trim().max(500, { error: "validation.tooLong" }),
});
export type GivePlanValues = z.infer<typeof givePlanSchema>;

/** What can be added to a plan, in the order the page lists it. Credits are counted in blocks. */
export const EXTRA_FEATURES = ["workspaces", "websites", "aiCredits"] as const;
export type ExtraFeature = (typeof EXTRA_FEATURES)[number];
export type Extras = Record<ExtraFeature, number>;
export const NO_EXTRAS: Extras = { workspaces: 0, websites: 0, aiCredits: 0 };

/** The extras as far as this package offers them, never past the most it sells. */
export const withinOffer = (pkg: PublicPackage, extras: Extras): Extras => ({
  workspaces: Math.min(extras.workspaces, pkg.extras.workspaces?.max ?? 0),
  websites: Math.min(extras.websites, pkg.extras.websites?.max ?? 0),
  aiCredits: Math.min(extras.aiCredits, pkg.extras.aiCredits?.max ?? 0),
});

/** The request for a package, a period and what is added. `keep` null: the oldest workspaces stay. */
export const toChoice = (pkg: PublicPackage, period: PlanChoice["period"], extras: Extras, keep: string[] | null): PlanChoice => ({
  packageId: pkg.id,
  period,
  ...(EXTRA_FEATURES.some((feature) => extras[feature] > 0) ? { lines: extras } : {}),
  ...(keep ? { keepWorkspaceIds: keep } : {}),
});

export const toGivePlanRequest = (choice: PlanChoice, startKey: string, values: GivePlanValues): GivePlanBody => ({
  ...choice,
  startKey,
  reason: values.reason.trim(),
  message: values.message.trim() || null,
});

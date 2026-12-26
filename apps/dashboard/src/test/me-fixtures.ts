import type { Me } from "@/lib/session";

type Account = Me["accounts"][number];
type Usage = Account["usage"];

const limit = (max: number | null) =>
  max === null ? { unlimited: true, max: null } : { unlimited: false, max };

/** An account's usage as `me` carries it: 2 of 3 people, 1 of 2 workspaces, 820 AI credits left. */
export const meUsage = (extra: Partial<Usage> = {}): Usage => ({
  plan: "subscription",
  includesMarketing: true,
  features: [
    { feature: "users", limit: limit(3), used: 2, overridden: false, addOns: 0, gifts: 0 },
    { feature: "workspaces", limit: limit(2), used: 1, overridden: false, addOns: 0, gifts: 0 },
    { feature: "aiCredits", limit: limit(500), used: null, overridden: false, addOns: 0, gifts: 0 },
    { feature: "storageMb", limit: limit(1024), used: 12, overridden: false, addOns: 0, gifts: 0 },
  ],
  storage: {
    usedBytes: 12 * 1024 * 1024,
    limitBytes: 1024 * 1024 * 1024,
    unlimited: false,
    baseBytes: 100 * 1024 * 1024,
  },
  gifts: [],
  credits: {
    unlimited: false,
    allowance: 500,
    monthly: 320,
    packs: 500,
    low: false,
    nextResetAt: "2026-02-05T09:00:00.000Z",
  },
  ...extra,
});

/** One of `me`'s accounts: an Egypt account on a plan, with room to add. */
export const meAccount = (extra: Partial<Account> = {}): Account => ({
  id: "a1",
  role: "owner",
  ownerName: null,
  deletionScheduledFor: null,
  workspaceNames: [],
  suspension: null,
  subscription: null,
  plan: "subscription",
  onboarding: null,
  planEnded: false,
  usage: meUsage(),
  ...extra,
});

/** The account's add-ons (`addOns_get`): `forSale` priced and buyable, the rest not sold. */
export const meAddOns = (forSale: string[] = ["users", "workspaces", "aiCredits"]) => ({
  open: true,
  paymentsOpen: true,
  simulated: true,
  offers: ["users", "workspaces", "aiCredits"].map((feature) => ({
    feature,
    unitPrice: forSale.includes(feature) ? 9_900 : null,
    currency: "EGP",
    packSize: feature === "aiCredits" && forSale.includes(feature) ? 500 : null,
    unavailable: forSale.includes(feature) ? null : "not_sold",
  })),
  bought: [],
});

/** Every customer-facing flag on (`flags_get`). */
export const flagsOn = {
  customer_signup: true,
  customer_invites: true,
  account_recovery: true,
  customer_subscriptions: true,
  add_ons: true,
  ai_chat: true,
  ai_feedback: true,
  workspace_brief: true,
  brand_assets: true,
  ai_media: true,
  ai_video: true,
  agents: true,
  sites: true,
  site_pages: true,
  own_domains: true,
};

/** The account's lines (`lines_list`): a healthy plan covering two workspaces, with one more slot priced or not sold. */
export const meLines = (forSale = true, extra: object = {}) => ({
  open: true,
  paymentsOpen: true,
  simulated: true,
  covered: { workspaces: 2, websites: 0 },
  offers: ["workspaces", "websites"].map((feature) => ({
    feature,
    monthlyPrice: forSale ? 9_900 : null,
    currency: "EGP",
    charge: forSale ? { amount: 4_950, days: 15, ofDays: 30 } : null,
    paidUntil: "2026-02-01T09:00:00.000Z",
    unavailable: forSale ? null : "not_sold",
  })),
  slots: [],
  credits: null,
  renewal: null,
  locked: [],
  ...extra,
});

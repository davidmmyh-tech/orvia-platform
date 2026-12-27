/** Test data for the billing module's tests: one Egypt account on a test (simulated) plan. */

export const limits = {
  users: { unlimited: false, max: 3 },
  workspaces: { unlimited: false, max: 1 },
  aiCredits: { unlimited: true },
};

export const activeSubscription = {
  id: "s1",
  status: "active",
  package: { id: "00000000-0000-4000-8000-000000000001", key: "starter" },
  period: "month_1",
  currentPeriod: {
    number: 1,
    startsAt: "2026-01-05T09:00:00.000Z",
    endsAt: "2026-02-05T09:00:00.000Z",
    period: "month_1",
    amount: 34_900,
    given: false,
    currency: "EGP",
    name: { en: "Test Starter", ar: "اختبار البداية" },
    limits,
    rolloverEnabled: false,
    rolloverCap: null,
  },
  cancelAtPeriodEnd: false,
  scheduledChange: null,
  nextPeriod: null,
  simulated: true,
  checkoutUrl: null,
  createdAt: "2026-01-05T09:00:00.000Z",
  canceledAt: null,
  endReason: null,
};

export const state = (subscription: unknown = activeSubscription, extra: object = {}) => ({
  subscription,
  subscriptionsOpen: true,
  paymentsOpen: true,
  simulated: true,
  endsSoon: false,
  ...extra,
});

const pkg = (n: number, key: string, monthly: number, yearly: number) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  key,
  name: { en: `Test ${key}`, ar: `اختبار ${key}` },
  description: { en: "A test package.", ar: "باقة اختبار." },
  limits: { ...limits, storageMb: { unlimited: false, max: 1024 } },
  rollover: { enabled: false, cap: null },
  websitesCovered: n,
  includesMarketing: true,
  includesOwnDomain: false,
  customDesigns: 0,
  prices: [
    { period: "month_1", amount: monthly, currency: "EGP" },
    { period: "month_12", amount: yearly, currency: "EGP" },
  ],
  extras: { workspaces: null, websites: null, aiCredits: null },
  card: {},
});

export const packages = {
  text: null,
  packages: [pkg(1, "starter", 34_900, 349_000), pkg(2, "team", 69_900, 838_800)],
  vatNote: { en: "Prices include VAT.", ar: "الأسعار شاملة الضريبة." },
};

export const payment = {
  id: "p1",
  kind: "charge",
  status: "succeeded",
  amount: 34_900,
  currency: "EGP",
  receiptNumber: "2026-000001",
  createdAt: "2026-01-05T09:00:00.000Z",
  settledAt: "2026-01-05T09:00:00.000Z",
  simulated: true,
  failureCode: null,
  checkoutUrl: null,
  packageName: { en: "Test Starter", ar: "اختبار البداية" },
  period: "month_1",
  periodStartsAt: "2026-01-05T09:00:00.000Z",
  periodEndsAt: "2026-02-05T09:00:00.000Z",
  addOn: null,
  lines: [],
  refundOfId: null,
  refunded: 0,
  refundRequest: null,
};

/** What `usage_get` answers: the plan's source and each limit with what is in use. */
export const usage = (extra: object = {}) => ({
  plan: "subscription",
  features: [
    {
      feature: "users",
      limit: { unlimited: false, max: 3 },
      used: 2,
      overridden: false,
      addOns: 0,
      gifts: 0,
    },
    {
      feature: "workspaces",
      limit: { unlimited: false, max: 1 },
      used: 1,
      overridden: false,
      addOns: 0,
      gifts: 0,
    },
    {
      feature: "aiCredits",
      limit: { unlimited: true, max: null },
      used: null,
      overridden: false,
      addOns: 0,
      gifts: 0,
    },
  ],
  credits: {
    unlimited: true,
    allowance: null,
    monthly: 0,
    packs: 0,
    low: false,
    nextResetAt: null,
  },
  gifts: [],
  ...extra,
});

/** What `addOns_list` answers: Egypt prices on the test payments, nothing bought yet. */
export const addOns = (extra: object = {}) => ({
  open: true,
  paymentsOpen: true,
  simulated: true,
  offers: [
    { feature: "users", unitPrice: 9_900, currency: "EGP", packSize: null, unavailable: null },
    {
      feature: "aiCredits",
      unitPrice: null,
      currency: "EGP",
      packSize: null,
      unavailable: "unlimited",
    },
  ],
  bought: [],
  ...extra,
});

export const boughtPeople = {
  id: "ao2",
  feature: "users",
  quantity: 2,
  credits: null,
  paymentId: "p2",
  boughtAt: "2026-01-10T09:00:00.000Z",
  removedAt: null,
};

/** A workspace bought once and for good, before extra workspaces became renewing lines: history only. */
export const boughtWorkspaces = {
  id: "ao1",
  feature: "workspaces",
  quantity: 2,
  credits: null,
  paymentId: "p2",
  boughtAt: "2026-01-10T09:00:00.000Z",
  removedAt: null,
};

export { meLines as lines } from "@/test/me-fixtures";

/** A paid workspace slot, in use by the second shop. */
export const slot = (extra: object = {}) => ({
  id: "s1",
  feature: "workspaces",
  monthlyPrice: 9_900,
  currency: "EGP",
  paidUntil: "2026-02-01T09:00:00.000Z",
  renews: true,
  usedBy: "Second shop",
  ...extra,
});

const count = (extra: object = {}) => ({ now: 0, free: 0, renewing: 0, freeRenewing: 0, ...extra });

/** The next renewal: the plan and the second shop's slot, both workspaces staying. */
export const renewal = (extra: object = {}) => ({
  renewsAt: "2026-02-01T09:00:00.000Z",
  period: "month_1",
  planAmount: 34_900,
  currency: "EGP",
  total: 44_800,
  lines: [
    {
      feature: "workspaces",
      amount: 9_900,
      monthlyPrice: 9_900,
      credits: null,
      days: null,
      workspaceName: "Second shop",
    },
  ],
  workspaces: [
    {
      id: "w1",
      name: "Test Business 1",
      keep: true,
      stays: true,
      websiteOn: false,
      keepWebsite: true,
      websiteStays: false,
    },
    {
      id: "w2",
      name: "Second shop",
      keep: true,
      stays: true,
      websiteOn: false,
      keepWebsite: true,
      websiteStays: false,
    },
  ],
  slots: { workspaces: count({ now: 1, renewing: 1 }), websites: count() },
  ...extra,
});

/** What `subscriptions_quote` answers for the first package, a month: the plan alone, both workspaces covered. */
export const quote = (extra: object = {}) => ({
  name: { en: "Test starter", ar: "اختبار starter" },
  betterDeal: null,
  period: "month_1",
  planAmount: 34_900,
  currency: "EGP",
  total: 34_900,
  lines: [],
  linesOpen: true,
  offers: [
    { feature: "workspaces", monthlyPrice: 9_900, amount: 9_900, credits: null, max: 50, unavailable: null },
    { feature: "websites", monthlyPrice: 4_900, amount: 4_900, credits: null, max: 50, unavailable: null },
    { feature: "aiCredits", monthlyPrice: null, amount: null, credits: null, max: 50, unavailable: "not_sold" },
  ],
  covered: { workspaces: 1, websites: 0 },
  slotsToKeepAll: 0,
  workspaces: [{ id: "w1", name: "Test Business 1", stays: true }],
  ...extra,
});

/** What `subscriptions_quoteChange` answers with nothing changed: nothing today, the renewal as it stands. */
export const changeQuote = (extra: object = {}) => ({
  packageId: activeSubscription.package.id,
  name: { en: "Test starter", ar: "اختبار starter" },
  currency: "EGP",
  today: { total: 0, days: null, lines: [] },
  next: renewal(),
  covered: { workspaces: 1, websites: 0 },
  credits: { blocks: 0, offer: null, unavailable: "not_sold" },
  betterDeal: null,
  ...extra,
});

/** Another package that gives more for less, as the API found it. */
export const betterDeal = {
  packageId: packages.packages[1]!.id,
  packageKey: "team",
  name: { en: "Test team", ar: "اختبار team" },
  amount: 69_900,
  saving: 24_600,
  more: [
    { feature: "users", has: 3, gives: 5 },
    { feature: "storageMb", has: 1024, gives: 5120 },
    { feature: "ownDomain", has: 0, gives: 1 },
    { feature: "aiCredits", has: 1500, gives: null },
  ],
};

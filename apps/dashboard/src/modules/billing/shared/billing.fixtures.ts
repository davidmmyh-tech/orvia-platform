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
    region: "egypt",
    amount: 34_900,
    currency: "EGP",
    name: { en: "Test Starter", ar: "اختبار البداية" },
    limits,
    rolloverEnabled: false,
    rolloverCap: null,
  },
  cancelAtPeriodEnd: false,
  scheduledChange: null,
  nextRetryAt: null,
  simulated: true,
  checkoutUrl: null,
  createdAt: "2026-01-05T09:00:00.000Z",
  canceledAt: null,
  endReason: null,
};

export const state = (subscription: unknown = activeSubscription, extra: object = {}) => ({
  subscription,
  region: "egypt",
  subscriptionsOpen: true,
  paymentsOpen: true,
  simulated: true,
  ...extra,
});

const pkg = (n: number, key: string, monthly: number, yearly: number) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  key,
  name: { en: `Test ${key}`, ar: `اختبار ${key}` },
  description: { en: "A test package.", ar: "باقة اختبار." },
  limits,
  rollover: { enabled: false, cap: null },
  prices: [
    { region: "egypt", period: "month_1", amount: monthly, currency: "EGP" },
    { region: "egypt", period: "month_12", amount: yearly, currency: "EGP" },
    { region: "global", period: "month_1", amount: 4_900, currency: "USD" },
  ],
  card: {},
});

export const packages = {
  text: null,
  packages: [pkg(1, "starter", 34_900, 349_000), pkg(2, "team", 69_900, 838_800)],
  vatNotes: { egypt: { en: "Prices include VAT.", ar: "الأسعار شاملة الضريبة." }, global: null },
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
  card: { brand: "test", last4: "4242" },
  failureCode: null,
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
  trialEndsAt: null,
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
    nextResetAt: null,
  },
  gifts: [],
  ...extra,
});

/** What `addOns_list` answers: Egypt prices on the test payments, nothing bought yet. */
export const addOns = (extra: object = {}) => ({
  region: "egypt",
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
  period: "month_1",
  planAmount: 34_900,
  currency: "EGP",
  total: 34_900,
  lines: [],
  linesOpen: true,
  offers: [
    { feature: "workspaces", monthlyPrice: 9_900, amount: 9_900, unavailable: null },
    { feature: "websites", monthlyPrice: 4_900, amount: 4_900, unavailable: null },
  ],
  covered: { workspaces: 1, websites: 0 },
  slotsToKeepAll: 0,
  workspaces: [{ id: "w1", name: "Test Business 1", stays: true }],
  ...extra,
});

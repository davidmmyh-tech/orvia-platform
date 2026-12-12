/** Test data for the billing module's tests: one Egypt account on a test (simulated) plan. */

export const limits = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 1 }, aiCredits: { unlimited: true } };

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
  refundOfId: null,
  refunded: 0,
  refundRequest: null,
};

/** What `usage_get` answers: the plan's source and each limit with what is in use. */
export const usage = (extra: object = {}) => ({
  plan: "subscription",
  trialEndsAt: null,
  enforced: true,
  features: [
    { feature: "users", limit: { unlimited: false, max: 3 }, used: 2, overridden: false },
    { feature: "workspaces", limit: { unlimited: false, max: 1 }, used: 1, overridden: false },
    { feature: "aiCredits", limit: { unlimited: true, max: null }, used: null, overridden: false },
  ],
  ...extra,
});

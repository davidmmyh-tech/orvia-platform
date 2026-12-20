import type { Package } from "./packages.service";

/** A complete active package, version 2. Placeholder data. */
export const activePackage: Package = {
  id: "p1",
  key: "test-starter",
  status: "active",
  sortOrder: 0,
  revision: 4,
  currentVersion: 2,
  createdAt: "2026-01-05T09:00:00.000Z",
  publishedAt: "2026-01-05T10:00:00.000Z",
  archivedAt: null,
  replacement: null,
  name: { en: "Test starter", ar: "بداية اختبار" },
  description: { en: "A test package.", ar: "باقة اختبار." },
  limits: { users: { unlimited: false, max: 3 }, workspaces: { unlimited: true, max: null }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } },
  rollover: { enabled: false, cap: null },
  websitesCovered: 0,
  includesMarketing: true,
  kind: "marketing",
  prices: [
    { region: "egypt", period: "month_1", amount: 150_000, currency: "EGP" },
    { region: "global", period: "month_1", amount: 4_900, currency: "USD" },
    { region: "global", period: "month_12", amount: 49_000, currency: "USD" },
  ],
  card: { features: [{ en: "One agent", ar: "وكيل واحد" }], cta: { en: "Start", ar: "ابدأ" }, highlighted: false },
  missing: [],
  versions: [
    { version: 2, savedAt: "2026-01-05T11:00:00.000Z", savedBy: "Test Admin" },
    { version: 1, savedAt: "2026-01-05T09:00:00.000Z", savedBy: "Test Admin" },
  ],
};

export const draftPackage: Package = {
  ...activePackage,
  id: "p2",
  key: "test-draft",
  status: "draft",
  sortOrder: 1,
  revision: 1,
  currentVersion: 1,
  publishedAt: null,
  description: { en: "", ar: "" },
  limits: { users: null, workspaces: null, aiCredits: null, storageMb: null },
  prices: [],
  card: { features: [], cta: { en: "", ar: "" }, highlighted: false },
  missing: ["description.en", "description.ar", "limits.users", "limits.workspaces", "limits.aiCredits", "limits.storageMb", "prices.egypt", "prices.global", "card.features", "card.cta.en", "card.cta.ar"],
  versions: [{ version: 1, savedAt: "2026-01-05T09:00:00.000Z", savedBy: "Test Admin" }],
};

export const staff = (role: "admin" | "editor") => ({ id: "s1", username: `test-${role}-1`, displayName: `Test ${role}`, role });

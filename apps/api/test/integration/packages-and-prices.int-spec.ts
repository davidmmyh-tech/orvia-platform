import { localPackages, publicPackagesSchema } from "@orvistra/content";
import { Packages } from "@/modules/core/packages/packages.module";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
type Pkg = {
  id: string;
  key: string;
  status: string;
  revision: number;
  currentVersion: number;
  missing: string[];
  card: { highlighted: boolean };
  details?: { field: string; rule: string }[];
  prices: { region: string; period: string; amount: number; currency: string }[];
  /** On a refusal. */
  errorCode?: string;
};

const PACKAGES = "/v1/admin/packages";

const details = {
  description: { en: "A test package.", ar: "باقة اختبار." },
  limits: { users: { unlimited: false, max: 3 }, workspaces: { unlimited: true, max: null }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } },
  rollover: { enabled: true, cap: 200 },
};
const card = { features: [{ en: "One agent", ar: "وكيل واحد" }], cta: { en: "Start", ar: "ابدأ" }, highlighted: true };
const bothRegions = [
  { region: "egypt", period: "month_1", amount: 150_000 },
  { region: "egypt", period: "month_12", amount: 1_500_000 },
  { region: "global", period: "month_1", amount: 4_900 },
] as const;

describe("Packages and prices (integration)", () => {
  let t: TestApp;
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  async function signedInEditor() {
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    return editor;
  }

  async function create(key = "test-starter"): Promise<Pkg> {
    const res = await admin.post(PACKAGES, { key, name: { en: "Test starter", ar: "بداية اختبار" } }).expect(201);
    return res.body.data;
  }

  async function update(pkg: Pkg, body: object, status = 200): Promise<Pkg> {
    const res = await admin.patch(`${PACKAGES}/${pkg.id}`, { revision: pkg.revision, ...body }).expect(status);
    return res.body.data ?? res.body;
  }

  async function setPrices(pkg: Pkg, prices: readonly object[], status = 200, browser = admin) {
    const res = await browser.put(`${PACKAGES}/${pkg.id}/prices`, { revision: pkg.revision, prices }).expect(status);
    return res.body.data ?? res.body;
  }

  async function setCard(pkg: Pkg, body: object, status = 200): Promise<Pkg> {
    const res = await admin.put(`${PACKAGES}/${pkg.id}/card`, { revision: pkg.revision, card: body }).expect(status);
    return res.body.data ?? res.body;
  }

  /** A complete active package. */
  async function published(key = "test-starter"): Promise<Pkg> {
    let pkg = await update(await create(key), details);
    pkg = await setCard(pkg, card);
    pkg = await setPrices(pkg, bothRegions);
    return (await admin.post(`${PACKAGES}/${pkg.id}/publish`).expect(200)).body.data;
  }

  const refreshes = () => t.prisma.landingRefresh.count();
  const auditOf = (action: string) => t.prisma.auditEvent.findMany({ where: { action }, orderBy: { occurredAt: "asc" } });

  describe("drafts", () => {
    it("creates a draft, last in the list, with nothing set but its name", async () => {
      await create("test-one");
      const pkg = await create("test-two");
      expect(pkg).toMatchObject({ status: "draft", currentVersion: 1, revision: 1, sortOrder: 1, prices: [] });
      expect(pkg.missing).toEqual(["description.en", "description.ar", "limits.users", "limits.workspaces", "limits.aiCredits", "limits.storageMb", "prices.egypt", "prices.global", "card.features", "card.cta.en", "card.cta.ar"]);
      expect(await auditOf("package.created")).toHaveLength(2);
    });

    it("refuses a key in use or of the wrong shape, and empty names", async () => {
      await create("test-one");
      expect((await admin.post(PACKAGES, { key: "test-one", name: { en: "A", ar: "ب" } }).expect(409)).body.errorCode).toBe("package_key_taken");
      expect((await admin.post(PACKAGES, { key: "Test One", name: { en: "A", ar: "ب" } }).expect(400)).body.errorCode).toBe("validation_failed");
      const empty = await admin.post(PACKAGES, { key: "test-two", name: { en: "A", ar: " " } }).expect(400);
      expect(empty.body.details).toEqual([{ field: "name.ar", rule: "required" }]);
    });

    it("changes a draft in place, and refuses a save from an older revision", async () => {
      const pkg = await create();
      const saved = await update(pkg, details);
      expect(saved).toMatchObject({ currentVersion: 1, revision: 2, limits: details.limits, rollover: details.rollover, websitesCovered: 0 });
      // Websites covered: saved with the version, and refused out of bounds.
      const covered = await update(saved, { websitesCovered: 2 });
      expect(covered).toMatchObject({ websitesCovered: 2, revision: 3 });
      expect((await t.prisma.packageVersion.findFirstOrThrow({ where: { packageId: pkg.id } })).websitesCovered).toBe(2);
      await admin.patch(`${PACKAGES}/${pkg.id}`, { revision: covered.revision, websitesCovered: -1 }).expect(400);
      const stale = await admin.patch(`${PACKAGES}/${pkg.id}`, { revision: pkg.revision, description: details.description }).expect(409);
      expect(stale.body.errorCode).toBe("package_version_conflict");
      expect(await t.prisma.packageVersion.count()).toBe(1);
      // A draft is not public: no landing refresh.
      expect(await refreshes()).toBe(0);
    });

    it("refuses rollover with unlimited credits, and a cell priced twice", async () => {
      const pkg = await create();
      const res = await admin
        .patch(`${PACKAGES}/${pkg.id}`, { revision: pkg.revision, limits: { ...details.limits, aiCredits: { unlimited: true, max: null } }, rollover: { enabled: true, cap: 10 } })
        .expect(400);
      expect(res.body.details).toEqual([{ field: "rollover.enabled", rule: "invalid" }]);
      const twice = await setPrices(pkg, [bothRegions[0], bothRegions[0]], 400);
      expect(twice.details).toEqual([{ field: "prices.1", rule: "duplicate" }]);
      const zero = await setPrices(pkg, [{ region: "egypt", period: "month_1", amount: 0 }], 400);
      expect(zero.errorCode).toBe("validation_failed");
    });

    it("publishes only when complete: names, limits, a price in each region", async () => {
      let pkg = await setCard(await update(await create(), details), card);
      pkg = await setPrices(pkg, [bothRegions[0]]);
      const refused = await admin.post(`${PACKAGES}/${pkg.id}/publish`).expect(409);
      expect(refused.body).toMatchObject({ errorCode: "package_not_publishable", details: [{ field: "prices.global", rule: "required" }] });

      pkg = await setPrices(pkg, bothRegions);
      const active = (await admin.post(`${PACKAGES}/${pkg.id}/publish`).expect(200)).body.data;
      expect(active).toMatchObject({ status: "active", missing: [] });
      expect(await refreshes()).toBe(1);
      expect((await admin.post(`${PACKAGES}/${pkg.id}/publish`).expect(409)).body.errorCode).toBe("conflict");
    });

    it("deletes a draft only", async () => {
      const draft = await create("test-draft");
      await admin.delete(`${PACKAGES}/${draft.id}`).expect(204);
      const active = await published();
      expect((await admin.delete(`${PACKAGES}/${active.id}`).expect(409)).body.errorCode).toBe("conflict");
      expect(await auditOf("package.deleted")).toHaveLength(1);
    });
  });

  describe("prices and the landing card", () => {
    it("records only the price cells that changed", async () => {
      let pkg = await published();
      pkg = await setPrices(pkg, [...bothRegions.slice(0, 2), { region: "global", period: "month_1", amount: 5_900 }]);

      const prices = await t.prisma.packagePrice.findMany({ where: { version: { packageId: pkg.id, version: pkg.currentVersion } } });
      expect(prices.find((p) => p.region === "global")).toMatchObject({ amount: 5_900, currency: "USD" });
      const events = await auditOf("package.prices_changed");
      expect(events[1]).toMatchObject({ before: { version: 1, "prices.global.month_1": 4_900 }, after: { version: 2, "prices.global.month_1": 5_900 } });
    });

    it("needs a landing card to publish, and saves it in place, never as a new version", async () => {
      let pkg = await setCard(await update(await create(), details), { features: [], cta: { en: "Start", ar: "" }, highlighted: false });
      pkg = await setPrices(pkg, bothRegions);
      expect(pkg.missing).toEqual(["card.features", "card.cta.ar"]);
      const refused = await admin.post(`${PACKAGES}/${pkg.id}/publish`).expect(409);
      expect(refused.body.details).toEqual([{ field: "card.features", rule: "required" }, { field: "card.cta.ar", rule: "required" }]);

      pkg = await setCard(pkg, card);
      const active: Pkg = (await admin.post(`${PACKAGES}/${pkg.id}/publish`).expect(200)).body.data;
      await t.prisma.landingRefresh.deleteMany();
      const saved = await setCard(active, { ...card, highlighted: false });
      expect(saved).toMatchObject({ card: { highlighted: false }, currentVersion: active.currentVersion, revision: active.revision + 1 });
      expect(await t.prisma.packageVersion.count()).toBe(1);
      expect(await refreshes()).toBe(1);
      const event = (await auditOf("package.card_updated")).at(-1);
      expect(event).toMatchObject({ before: { "card.highlighted": true }, after: { "card.highlighted": false } });
      expect(Object.keys(event!.after as object)).toEqual(["card.highlighted"]);
      expect((await setCard(saved, { ...card, cta: { en: "", ar: "" } }, 409)).details).toEqual([
        { field: "card.cta.en", rule: "required" },
        { field: "card.cta.ar", rule: "required" },
      ]);
    });

    it("lets an active package published before cards save other parts, but not lose what it has", async () => {
      const pkg = await published();
      await t.prisma.package.update({ where: { id: pkg.id }, data: { card: { features: [], cta: { en: "", ar: "" }, highlighted: false } } });
      const saved = await update(pkg, { rollover: { enabled: false, cap: null } });
      expect(saved.missing).toEqual(["card.features", "card.cta.en", "card.cta.ar"]);
      expect((await setPrices(saved, [bothRegions[0]], 409)).details).toEqual([{ field: "prices.global", rule: "required" }]);
    });

    it("gives an active package a new version on each save, keeping the old one", async () => {
      const pkg = await published();
      const before = await refreshes();
      const saved = await setPrices(pkg, [...bothRegions, { region: "global", period: "month_12", amount: 49_000 }]);
      expect(saved).toMatchObject({ currentVersion: 2, revision: pkg.revision + 1 });
      expect((saved as Pkg & { versions: { version: number }[] }).versions.map((v) => v.version)).toEqual([2, 1]);
      const old = await t.prisma.packageVersion.findFirstOrThrow({ where: { packageId: pkg.id, version: 1 }, include: { prices: true } });
      expect(old.prices).toHaveLength(3);
      expect(await refreshes()).toBeGreaterThanOrEqual(before);
    });

    it("keeps the database's own checks", async () => {
      const pkg = await published();
      const version = await t.prisma.packageVersion.findFirstOrThrow({ where: { packageId: pkg.id } });
      // A region's prices are in its currency.
      await expect(t.prisma.packagePrice.create({ data: { versionId: version.id, region: "egypt", period: "month_3", amount: 100, currency: "USD" } })).rejects.toThrow();
      // Amounts and rollover in bounds.
      await expect(t.prisma.packagePrice.create({ data: { versionId: version.id, region: "egypt", period: "month_3", amount: 0, currency: "EGP" } })).rejects.toThrow();
      await expect(t.prisma.packageVersion.update({ where: { id: version.id }, data: { rolloverEnabled: true, rolloverCap: null } })).rejects.toThrow();
      // Never its own replacement; its current version exists.
      await expect(t.prisma.package.update({ where: { id: pkg.id }, data: { replacementId: pkg.id } })).rejects.toThrow();
      await expect(t.prisma.package.update({ where: { id: pkg.id }, data: { currentVersion: 9 } })).rejects.toThrow();
      // One row of pricing text.
      await expect(t.prisma.pricingText.create({ data: { id: "other", text: {}, updatedAt: new Date() } })).rejects.toThrow();
    });

    it("refuses a save that would leave an active package incomplete", async () => {
      const pkg = await published();
      const res = await setPrices(pkg, [bothRegions[0]], 409);
      expect(res).toMatchObject({ errorCode: "package_not_publishable", details: [{ field: "prices.global", rule: "required" }] });
      const unset = await update(pkg, { limits: { ...details.limits, users: null } }, 409);
      expect(unset.errorCode).toBe("package_not_publishable");
    });

    it("lets editors read packages but not change them", async () => {
      const pkg = await published();
      const editor = await signedInEditor();
      expect((await editor.get(PACKAGES).expect(200)).body.data).toHaveLength(1);
      await editor.get(`${PACKAGES}/${pkg.id}`).expect(200);
      expect((await setPrices(pkg, bothRegions, 403, editor)).errorCode).toBe("forbidden");
      await editor.patch(`${PACKAGES}/${pkg.id}`, { revision: pkg.revision, rollover: { enabled: false, cap: null } }).expect(403);
      await editor.post(PACKAGES, { key: "test-other", name: { en: "A", ar: "ب" } }).expect(403);
      await editor.put("/v1/admin/vat-notes", { egypt: null, global: null }).expect(403);
      await editor.get("/v1/admin/pricing-text").expect(200);
      await editor.put("/v1/admin/pricing-text", { text: localPackages.text }).expect(403);
    });
  });

  describe("the pricing section's text", () => {
    it("is null until saved, then served with the packages; only complete; only changes recorded", async () => {
      expect((await admin.get("/v1/admin/pricing-text").expect(200)).body.data).toEqual({ text: null, updatedAt: null, updatedBy: null });
      expect((await t.http().get("/v1/packages").expect(200)).body.data.text).toBeNull();

      const empty = await admin.put("/v1/admin/pricing-text", { text: { ...localPackages.text, badge: { en: "Popular", ar: " " }, extra: 1 } }).expect(400);
      expect(empty.body.details).toEqual([{ field: "text.extra", rule: "unknownField" }]);
      const blank = await admin.put("/v1/admin/pricing-text", { text: { ...localPackages.text, badge: { en: "Popular", ar: " " } } }).expect(400);
      expect(blank.body.details).toEqual([{ field: "text.badge.ar", rule: "required" }]);

      const before = await refreshes();
      await admin.put("/v1/admin/pricing-text", { text: localPackages.text }).expect(200);
      const saved = await admin.put("/v1/admin/pricing-text", { text: { ...localPackages.text, badge: { en: "Popular", ar: "شائع" } } }).expect(200);
      expect(saved.body.data).toMatchObject({ text: { badge: { en: "Popular", ar: "شائع" } }, updatedBy: expect.any(String) });
      expect((await t.http().get("/v1/packages").expect(200)).body.data.text.badge).toEqual({ en: "Popular", ar: "شائع" });
      expect(await refreshes()).toBeGreaterThan(before);

      const events = await auditOf("pricing_text.updated");
      expect(events).toHaveLength(2);
      expect(events[1]).toMatchObject({ targetId: "landing", before: { "badge.en": "Most popular", "badge.ar": "الأكثر طلبًا" }, after: { "badge.en": "Popular", "badge.ar": "شائع" } });
      expect(Object.keys(events[1]!.after as object)).toHaveLength(2);
    });

    it("is seeded from the repo by content:seed, once, never over a saved text", async () => {
      const packages = t.app.get(Packages);
      expect(await packages.seedPricingText()).toBe(true);
      expect((await t.http().get("/v1/packages").expect(200)).body.data.text).toEqual(localPackages.text);
      await admin.put("/v1/admin/pricing-text", { text: { ...localPackages.text, badge: { en: "Popular", ar: "شائع" } } }).expect(200);
      expect(await packages.seedPricingText()).toBe(false);
      expect((await admin.get("/v1/admin/pricing-text").expect(200)).body.data.text.badge.en).toBe("Popular");
    });
  });

  describe("the public read", () => {
    it("serves active packages in order with every region's prices and the VAT notes, without signing in", async () => {
      const second = await published("test-second");
      const first = await published("test-first");
      await create("test-draft");
      await admin.put(`${PACKAGES}/order`, { packageIds: [first.id, second.id, (await t.prisma.package.findUniqueOrThrow({ where: { key: "test-draft" } })).id] }).expect(200);
      await admin.put("/v1/admin/vat-notes", { egypt: { en: "Prices include VAT.", ar: "الأسعار شاملة الضريبة." }, global: null }).expect(200);

      const res = await t.http().get("/v1/packages").expect(200);
      expect(publicPackagesSchema.parse(res.body.data)).toBeTruthy();
      expect(res.body.data.packages.map((p: { key: string }) => p.key)).toEqual(["test-first", "test-second"]);
      expect(res.body.data.packages[0]).toMatchObject({
        limits: { users: { unlimited: false, max: 3 }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } },
        rollover: { enabled: true, cap: 200 },
        websitesCovered: 0,
        card,
      });
      expect(res.body.data.packages[0].prices).toContainEqual({ region: "egypt", period: "month_1", amount: 150_000, currency: "EGP" });
      expect(res.body.data.vatNotes).toEqual({ egypt: { en: "Prices include VAT.", ar: "الأسعار شاملة الضريبة." }, global: null });
      expect(await auditOf("vat_note.updated")).toHaveLength(1);
    });

    it("shows a price change at once (the cache is cleared)", async () => {
      const pkg = await published();
      await t.http().get("/v1/packages").expect(200);
      await setPrices(pkg, [bothRegions[0], { region: "global", period: "month_1", amount: 7_900 }]);
      const res = await t.http().get("/v1/packages").expect(200);
      expect(res.body.data.packages[0].prices).toContainEqual({ region: "global", period: "month_1", amount: 7_900, currency: "USD" });
    });
  });

  describe("archive and order", () => {
    it("archives with an active replacement, leaves the landing, is read-only, and restores", async () => {
      const pkg = await published("test-old");
      const other = await published("test-new");
      const draft = await create("test-draft");
      expect((await admin.post(`${PACKAGES}/${pkg.id}/archive`, { replacementId: draft.id }).expect(400)).body.details).toEqual([{ field: "replacementId", rule: "invalid" }]);
      await admin.post(`${PACKAGES}/${pkg.id}/archive`, { replacementId: pkg.id }).expect(400);

      const archived = (await admin.post(`${PACKAGES}/${pkg.id}/archive`, { replacementId: other.id }).expect(200)).body.data;
      expect(archived).toMatchObject({ status: "archived", replacement: { id: other.id, key: "test-new" } });
      expect((await t.http().get("/v1/packages").expect(200)).body.data.packages.map((p: { key: string }) => p.key)).toEqual(["test-new"]);
      expect((await update(archived, { rollover: { enabled: false, cap: null } }, 409)).errorCode).toBe("conflict");

      const restored = (await admin.post(`${PACKAGES}/${pkg.id}/restore`).expect(200)).body.data;
      expect(restored).toMatchObject({ status: "active", replacement: null, archivedAt: null });
      expect(await auditOf("package.archived")).toHaveLength(1);
      expect(await auditOf("package.restored")).toHaveLength(1);
    });

    it("reorders only with every package once", async () => {
      const a = await create("test-a");
      const b = await create("test-b");
      expect((await admin.put(`${PACKAGES}/order`, { packageIds: [b.id] }).expect(409)).body.errorCode).toBe("conflict");
      await admin.put(`${PACKAGES}/order`, { packageIds: [b.id, b.id] }).expect(409);
      const res = await admin.put(`${PACKAGES}/order`, { packageIds: [b.id, a.id] }).expect(200);
      expect(res.body.data.map((p: Pkg) => p.key)).toEqual(["test-b", "test-a"]);
      const [event] = await auditOf("package.reordered");
      expect(event).toMatchObject({ before: { order: "test-a,test-b" }, after: { order: "test-b,test-a" } });
    });
  });
});

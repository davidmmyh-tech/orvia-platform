import sharp from "sharp";
import { defaultSettings, essential } from "@orvistra/templates";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const KEY = "test-storefront-internal-key-current-not-real";
const FACTS = { slug: "test-store-1", languages: ["en", "ar"], defaultLanguage: "ar" };
const EMPTY = { en: "", ar: "" };
const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();

/** docs/features/sites/templates.md */
describe("Stores: a store's site (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief"]) await t.setFlag(flag, true);
  });
  afterAll(() => t.app.close());

  const asStore = (storeId: string, path: string) => t.http().get(`/v1/storefront/store${path}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId);

  /** An account whose first workspace has a store with an address. Not published: the sites app decides who sees a site. */
  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const base = `/v1/workspaces/${workspaceId}`;
    const saved = (await a.browser.put(`${base}/store`, { ...FACTS, slug }).expect(200)).body.data;
    return { ...a, workspaceId, base, storeId: saved.id as string };
  }
  const save = (storeId: string, settings: object, version = essential.version, templateKey = "essential") =>
    t.prisma.storeTemplateSettings.create({ data: { storeId, templateKey, version, settings, updatedAt: t.clock.now() } });

  it("is a complete site before anything is saved: the template's defaults and the workspace's name", async () => {
    const s = await store();
    const site = (await asStore(s.storeId, "/site").expect(200)).body.data;
    expect(site).toEqual({
      template: "essential",
      version: essential.version,
      // The store's own date until its settings are saved; a later save moves it (below).
      updatedAt: (await t.prisma.store.findUniqueOrThrow({ where: { id: s.storeId } })).updatedAt.toISOString(),
      settings: defaultSettings(essential),
      facts: {
        name: "Test Business 1",
        offer: null,
        logo: { main: null, dark: null },
        colors: { main: null, accent: null, background: null, text: null },
        fonts: { heading: null, body: null },
        channels: [],
        country: "EG",
        languages: ["en", "ar"],
        defaultLanguage: "ar",
        // Nothing typed in the business details yet (business-details.md).
        contact: { phone: null, whatsapp: null, email: null, address: null, hours: null },
      },
      pictures: {},
      // No 3D model and no video is named before anything is saved.
      models: [],
      videos: {},
    });
    expect(await t.prisma.storeTemplateSettings.count()).toBe(0);
  });

  it("takes its facts from the brief and the brand kit as they are now, and its settings as saved", async () => {
    const s = await store();
    await s.browser.put(`${s.base}/brief/business`, { name: "Test Brand 1", offer: "  Handmade test bags ", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" }).expect(200);
    await s.browser.post(`${s.base}/brand/colors`, { hex: "#0a7f5b", role: "main" }).expect(201);
    t.clock.advance(1000);
    // A second colour of a role, and one with no role, are not the store's.
    await s.browser.post(`${s.base}/brand/colors`, { hex: "#111111", role: "main" }).expect(201);
    await s.browser.post(`${s.base}/brand/colors`, { hex: "#c9a227", role: "accent" }).expect(201);
    await s.browser.post(`${s.base}/brand/colors`, { hex: "#abcdef" }).expect(201);
    await s.browser.put(`${s.base}/brand/fonts`, { heading: "Cairo", body: "Tajawal" }).expect(200);
    const logo = (await s.browser.upload(`${s.base}/files`, { kind: "logo", slot: "main" }, { bytes: await picture(240, 80), name: "logo.png" }).expect(201)).body.data.id as string;
    const photo = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await picture(1200, 900), name: "hero.png" }).expect(201)).body.data.id as string;
    await save(s.storeId, { home: { hero: { title: { en: "Bags that last" }, picture: photo } } });

    const site = (await asStore(s.storeId, "/site").expect(200)).body.data;
    expect(site.facts).toMatchObject({
      name: "Test Brand 1",
      offer: "Handmade test bags",
      logo: { main: logo, dark: null },
      colors: { main: "#0A7F5B", accent: "#C9A227", background: null, text: null },
      fonts: { heading: "Cairo", body: "Tajawal" },
    });
    // Saved settings come back whole: what was saved, and the template's defaults for the rest.
    expect(site.settings.home.hero).toMatchObject({ title: { en: "Bags that last", ar: "" }, picture: photo, layout: "split" });
    expect(site.settings.home.highlights.items).toHaveLength(3);
    expect(site.pictures).toEqual({ [logo]: { width: 240, height: 80 }, [photo]: { width: 1200, height: 900 } });

    // The brief changes: the site follows, with nothing saved again.
    await s.browser.put(`${s.base}/brief/business`, { name: "Test Brand 2", offer: "Handmade test bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" }).expect(200);
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.facts.name).toBe("Test Brand 2");
  });

  it("serves only the pictures a store's pages show, and never to another store", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    const bytes = await picture(600, 400);
    const shown = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes, name: "shown.png" }).expect(201)).body.data.id as string;
    const kept = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await picture(300, 300), name: "private.png" }).expect(201)).body.data.id as string;
    await save(s.storeId, { about: { picture: shown } });

    const res = await asStore(s.storeId, `/pictures/${shown}`).buffer(true).expect(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    // The stored picture, as the workspace's own download gives it.
    const own = (await s.browser.get(`${s.base}/files/${shown}/content`).buffer(true).expect(200)).body as Buffer;
    expect((res.body as Buffer).equals(own)).toBe(true);
    expect(await sharp(res.body as Buffer).metadata()).toMatchObject({ format: "png", width: 600, height: 400 });

    // A file of the workspace that no page shows, and a store that does not own the file.
    expect((await asStore(s.storeId, `/pictures/${kept}`).expect(404)).body.errorCode).toBe("not_found");
    expect((await asStore(other.storeId, `/pictures/${shown}`).expect(404)).body.errorCode).toBe("not_found");
    // Another store naming the file in its own settings does not make it its own.
    await save(other.storeId, { about: { picture: shown } });
    expect((await asStore(other.storeId, "/site").expect(200)).body.data.pictures).toEqual({});
    await asStore(other.storeId, `/pictures/${shown}`).expect(404);

    // The file is deleted: the setting still names it, and the store has no such picture.
    await s.browser.delete(`${s.base}/files/${shown}`).expect(204);
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.pictures).toEqual({});
    await asStore(s.storeId, `/pictures/${shown}`).expect(404);
    await asStore(s.storeId, "/pictures/not-an-id").expect(400);
  });

  it("shows the defaults when saved settings cannot be read, and for a template that is gone", async () => {
    const s = await store();
    const newer = await save(s.storeId, { home: { hero: { title: { en: "From the future" } } } }, essential.version + 1);
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.settings).toEqual(defaultSettings(essential));
    await t.prisma.storeTemplateSettings.update({ where: { id: newer.id }, data: { version: essential.version, settings: { theme: { corners: "pointy" } } } });
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.settings).toEqual(defaultSettings(essential));
    // What was saved is left as it is, for whoever repairs it.
    expect((await t.prisma.storeTemplateSettings.findUniqueOrThrow({ where: { id: newer.id } })).settings).toEqual({ theme: { corners: "pointy" } });

    await t.prisma.store.update({ where: { id: s.storeId }, data: { templateKey: "no-such-template" } });
    expect((await asStore(s.storeId, "/site").expect(200)).body.data).toMatchObject({ template: "essential", settings: defaultSettings(essential) });
  });

  it("is for the sites app only, and each store reads its own", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    await save(s.storeId, { footer: { note: { en: "Made in a test." } } });
    expect((await t.http().get("/v1/storefront/store/site").set("x-orvistra-store-id", s.storeId).expect(401)).body.errorCode).toBe("unauthorized");
    expect((await t.http().get("/v1/storefront/store/site").set("x-orvistra-internal-key", "made-up-key-made-up-key-made-up-key").set("x-orvistra-store-id", s.storeId).expect(401)).body.errorCode).toBe("unauthorized");
    expect((await asStore(other.storeId, "/site").expect(200)).body.data.settings.footer.note).toEqual(EMPTY);
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.settings.footer.note).toEqual({ en: "Made in a test.", ar: "" });
  });

  /** docs/features/sites/editor.md */
  describe("in the dashboard's editor", () => {
    const body = (changes: object, over: object = {}) => ({ template: "essential", version: essential.version, changes, ...over });

    it("is read by anyone in the workspace, and changed by the owner and admins only", async () => {
      const s = await store();
      const member = await fx.member(s.accountId, [s.workspaceId]);
      const admin = await fx.member(s.accountId, [], "admin-1@example.test", "admin");
      const outsider = await fx.account("owner-2@example.test", ["Other Business"]);

      const read = (await s.browser.get(`${s.base}/store/site`).expect(200)).body.data;
      expect(read).toMatchObject({ template: "essential", version: essential.version, settings: defaultSettings(essential), canEdit: true, pictures: {} });
      expect(read.facts.name).toBe("Test Business 1");
      expect(read.fontChoices).toContain("Cairo");
      expect((await member.browser.get(`${s.base}/store/site`).expect(200)).body.data.canEdit).toBe(false);

      expect((await member.browser.patch(`${s.base}/store/site`, body({ "footer.note": { en: "By a member", ar: "" } })).expect(403)).body.errorCode).toBe("forbidden");
      // A workspace of another account is not there at all.
      await outsider.browser.get(`${s.base}/store/site`).expect(404);
      await outsider.browser.patch(`${s.base}/store/site`, body({ "footer.note": { en: "By a stranger", ar: "" } })).expect(404);
      expect(await t.prisma.storeTemplateSettings.count()).toBe(0);

      const saved = (await admin.browser.patch(`${s.base}/store/site`, body({ "footer.note": { en: "By an admin", ar: "" } })).expect(200)).body.data;
      expect(saved.settings.footer.note).toEqual({ en: "By an admin", ar: "" });
      expect(saved.canEdit).toBe(true);
      expect(await t.prisma.storeTemplateSettings.findFirstOrThrow()).toMatchObject({ storeId: s.storeId, templateKey: "essential", version: essential.version, updatedById: admin.userId });
    });

    it("changes only the settings named, and the store's pages show them at once", async () => {
      const s = await store();
      const photo = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await picture(1200, 900), name: "hero.png" }).expect(201)).body.data.id as string;
      await s.browser.patch(`${s.base}/store/site`, body({ "home.hero.title": { en: "Bags that last", ar: "" }, "theme.colors.main": "#0A7F5B" })).expect(200);
      const second = (await s.browser.patch(`${s.base}/store/site`, body({ "home.hero.picture": photo, "home.highlights.items": [{ title: { en: "One", ar: "" }, text: { en: "", ar: "" } }], "home.hero.button.to": { kind: "url", url: "https://example.test/shop" } })).expect(200)).body.data;
      expect(second.pictures).toEqual({ [photo]: { width: 1200, height: 900 } });

      const site = (await asStore(s.storeId, "/site").expect(200)).body.data;
      expect(site.settings.home.hero).toMatchObject({ title: { en: "Bags that last", ar: "" }, picture: photo, button: { to: { kind: "url", url: "https://example.test/shop" } } });
      expect(site.settings.theme.colors.main).toBe("#0A7F5B");
      expect(site.settings.home.highlights.items).toEqual([{ title: { en: "One", ar: "" }, text: { en: "", ar: "" } }]);
      expect(site.settings.about).toEqual(defaultSettings(essential).about);
      await asStore(s.storeId, `/pictures/${photo}`).expect(200);
      expect(await t.prisma.storeTemplateSettings.count()).toBe(1);

      // What a page says of itself in a search result is the store's, kept apart from the template's settings; a title past what a result shows is refused.
      const before = site.updatedAt as string;
      t.clock.advance(60_000);
      await s.browser.patch(`${s.base}/store/site`, body({ "site.seo.about.title": { en: "About Test Business 1", ar: "" }, "site.seo.about.description": { en: "Who makes the bags.", ar: "" } })).expect(200);
      const after = (await asStore(s.storeId, "/site").expect(200)).body.data;
      expect(after.settings.site.seo.about).toEqual({ title: { en: "About Test Business 1", ar: "" }, description: { en: "Who makes the bags.", ar: "" } });
      expect((await t.prisma.store.findUniqueOrThrow({ where: { id: s.storeId } })).siteContent).toMatchObject({ seo: { about: { title: { en: "About Test Business 1" } } } });
      // The sitemap's date for the store's pages moved with the save.
      expect(new Date(after.updatedAt as string).getTime()).toBeGreaterThan(new Date(before).getTime());
      const long = (await s.browser.patch(`${s.base}/store/site`, body({ "site.seo.home.title": { en: "x".repeat(61), ar: "" } })).expect(400)).body;
      expect(long.details).toEqual([expect.objectContaining({ field: "site.seo.home.title" })]);
    });

    it("refuses a change the template does not take, and saves none of it", async () => {
      const s = await store();
      const other = await store("owner-2@example.test", "test-store-2");
      const theirs = (await other.browser.upload(`${other.base}/files`, { kind: "photo" }, { bytes: await picture(300, 300), name: "theirs.png" }).expect(201)).body.data.id as string;
      const refusal = async (changes: object) => {
        const res = await s.browser.patch(`${s.base}/store/site`, body(changes)).expect(400);
        expect(res.body.errorCode).toBe("validation_failed");
        return res.body.details;
      };
      expect(await refusal({ "home.hero.title": { en: "x".repeat(81), ar: "" }, "footer.note": { en: "Fine", ar: "" } })).toEqual([{ field: "home.hero.title", rule: "too_long" }]);
      expect(await refusal({ "nothing.here": 1 })).toEqual([{ field: "nothing.here", rule: "unknown_setting" }]);
      expect(await refusal({ "__proto__.polluted": 1 })).toEqual([{ field: "__proto__.polluted", rule: "unknown_setting" }]);
      expect(await refusal({ "home.hero.button.to": { kind: "url", url: "javascript:alert(1)" } })).toEqual([{ field: "home.hero.button.to", rule: "invalid" }]);
      expect(await refusal({ "theme.colors.main": "green" })).toEqual([{ field: "theme.colors.main", rule: "invalid" }]);
      // A picture must be a ready picture of this workspace: not another's, and not an id nothing has.
      expect(await refusal({ "home.hero.picture": theirs })).toEqual([{ field: "home.hero.picture", rule: "not_a_picture" }]);
      expect(await refusal({ "about.picture": "00000000-0000-4000-8000-00000000dead" })).toEqual([{ field: "about.picture", rule: "not_a_picture" }]);
      expect((await s.browser.patch(`${s.base}/store/site`, { template: "essential", version: 1, changes: "everything" }).expect(400)).body.errorCode).toBe("validation_failed");
      expect(await t.prisma.storeTemplateSettings.count({ where: { storeId: s.storeId } })).toBe(0);
    });

    it("refuses an editor that shows another template or version, and a store with no address", async () => {
      const s = await store();
      const change = { "footer.note": { en: "Late", ar: "" } };
      expect((await s.browser.patch(`${s.base}/store/site`, body(change, { version: essential.version + 1 })).expect(409)).body.errorCode).toBe("site_out_of_date");
      expect((await s.browser.patch(`${s.base}/store/site`, body(change, { template: "another" })).expect(409)).body.errorCode).toBe("site_out_of_date");
      expect(await t.prisma.storeTemplateSettings.count()).toBe(0);

      const fresh = await fx.account("owner-3@example.test", ["Test Business 3"]);
      const base = `/v1/workspaces/${fresh.workspaces[0]!.id}`;
      expect((await fresh.browser.get(`${base}/store/site`).expect(409)).body.errorCode).toBe("store_not_set_up");
      expect((await fresh.browser.patch(`${base}/store/site`, body(change)).expect(409)).body.errorCode).toBe("store_not_set_up");

      await t.setFlag("sites", false);
      expect((await s.browser.get(`${s.base}/store/site`).expect(403)).body.errorCode).toBe("sites_closed");
      expect((await s.browser.patch(`${s.base}/store/site`, body(change)).expect(403)).body.errorCode).toBe("sites_closed");
    });

    it("keeps both changes when two people save different settings at the same moment", async () => {
      const s = await store();
      const admin = await fx.member(s.accountId, [], "admin-1@example.test", "admin");
      await Promise.all([
        s.browser.patch(`${s.base}/store/site`, body({ "home.hero.title": { en: "From the owner", ar: "" } })).expect(200),
        admin.browser.patch(`${s.base}/store/site`, body({ "footer.note": { en: "From an admin", ar: "" } })).expect(200),
      ]);
      const { settings } = (await s.browser.get(`${s.base}/store/site`).expect(200)).body.data;
      expect(settings.home.hero.title.en).toBe("From the owner");
      expect(settings.footer.note.en).toBe("From an admin");
    });

    it("starts again from the defaults when the saved settings cannot be read", async () => {
      const s = await store();
      await save(s.storeId, { theme: { corners: "pointy" } });
      const { settings } = (await s.browser.patch(`${s.base}/store/site`, body({ "footer.note": { en: "Fixed", ar: "" } })).expect(200)).body.data;
      expect(settings).toEqual({ ...defaultSettings(essential), footer: { note: { en: "Fixed", ar: "" } } });
    });
  });

  /** docs/features/sites/templates.md, "What every store's site has" */
  it("keeps the announcement, the social links and the policies with the store, apart from the template's settings", async () => {
    const s = await store();
    const patch = (changes: object) => s.browser.patch(`${s.base}/store/site`, { template: "essential", version: essential.version, changes });
    const saved = (await patch({
      "site.announcement.show": true,
      "site.announcement.text": { en: "Free delivery this week", ar: "" },
      "site.social": [{ network: "instagram", url: "https://www.instagram.com/test-business-1" }],
      "site.policies.returns": { en: "Return within 14 days.", ar: "" },
      "footer.note": { en: "Made by hand", ar: "" },
    }).expect(200)).body.data;
    expect(saved.settings.site).toMatchObject({ announcement: { show: true, text: { en: "Free delivery this week", ar: "" } }, social: [{ network: "instagram", url: "https://www.instagram.com/test-business-1" }], policies: { returns: { en: "Return within 14 days.", ar: "" }, terms: { en: "", ar: "" } } });

    // With the store, not with the template: the template's own row holds none of it.
    const row = await t.prisma.store.findUniqueOrThrow({ where: { id: s.storeId } });
    expect(row.siteContent).toMatchObject({ announcement: { show: true }, social: [{ network: "instagram" }] });
    const own = await t.prisma.storeTemplateSettings.findFirstOrThrow({ where: { storeId: s.storeId } });
    expect(own.settings).not.toHaveProperty("site");
    expect(own.settings).toMatchObject({ footer: { note: { en: "Made by hand", ar: "" } } });

    // The store's pages read it as one of the settings, and it is there when the template's settings are not.
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.settings.site.announcement.text.en).toBe("Free delivery this week");
    await t.prisma.storeTemplateSettings.deleteMany();
    const bare = (await asStore(s.storeId, "/site").expect(200)).body.data.settings;
    expect(bare.footer.note).toEqual({ en: "", ar: "" });
    expect(bare.site.policies.returns.en).toBe("Return within 14 days.");

    // A change to the template's own settings leaves the store's content as it is; a link that is no address is refused.
    await patch({ "home.hero.title": { en: "Bags that last", ar: "" } }).expect(200);
    expect((await t.prisma.store.findUniqueOrThrow({ where: { id: s.storeId } })).siteContent).toEqual(row.siteContent);
    expect((await patch({ "site.social": [{ network: "instagram", url: "javascript:alert(1)" }] }).expect(400)).body.details).toEqual([{ field: "site.social", rule: "invalid" }]);
    // Content nobody can read is the defaults, never an error page.
    await t.prisma.store.update({ where: { id: s.storeId }, data: { siteContent: { social: "everywhere" } } });
    expect((await asStore(s.storeId, "/site").expect(200)).body.data.settings.site.social).toEqual([]);
  });

  it("goes with its store when the workspace is deleted", async () => {
    const s = await store();
    await save(s.storeId, { footer: { note: { en: "Made in a test." } } });
    await t.prisma.workspace.delete({ where: { id: s.workspaceId } });
    expect(await t.prisma.storeTemplateSettings.count()).toBe(0);
  });
});

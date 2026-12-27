import sharp from "sharp";
import { defaultSettings, essential, showcase, templates } from "@orvistra/templates";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const KEY = "test-storefront-internal-key-current-not-real";
const photo = () => sharp({ create: { width: 1200, height: 900, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();

/** docs/features/sites/templates.md, "Changing template" */
describe("Stores: choosing a template (integration)", () => {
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

  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const base = `/v1/workspaces/${workspaceId}`;
    const saved = (await a.browser.put(`${base}/store`, { slug, languages: ["en", "ar"], defaultLanguage: "en" }).expect(200)).body.data;
    const edit = (template: { key: string; version: number }, changes: object, status = 200) => a.browser.patch(`${base}/store/site`, { template: template.key, version: template.version, changes }).expect(status);
    const list = async () => (await a.browser.get(`${base}/store/site/templates`).expect(200)).body.data;
    const choose = async (template: string, status = 200) => (await a.browser.put(`${base}/store/site/templates/current`, { template }).expect(status)).body;
    return { ...a, workspaceId, base, storeId: saved.id as string, edit, list, choose };
  }
  /** The site as the stores app is told to draw it. */
  const drawn = async (storeId: string) => (await t.http().get("/v1/storefront/store/site").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).expect(200)).body.data;

  it("shows the store in every template before anything changes: its own words and pictures where the template has a place for them", async () => {
    const s = await store();
    const hero = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await photo(), name: "hero.png" }).expect(201)).body.data.id as string;
    await s.edit(essential, { "home.hero.title": { en: "Bags that last", ar: "" }, "home.hero.picture": hero, "home.closing.title": { en: "Only in the first", ar: "" }, "site.policies.returns": { en: "14 days", ar: "" } });

    const listed = await s.list();
    expect(listed).toMatchObject({ current: "essential", public: false, canEdit: true });
    expect(listed.templates.map((item: { key: string }) => item.key)).toEqual(Object.keys(templates));
    const [first, second] = listed.templates;
    expect(first).toMatchObject({ version: essential.version, settings: { home: { hero: { title: { en: "Bags that last" } } } } });
    expect(second).toMatchObject({ version: showcase.version, settings: { home: { hero: { title: { en: "Bags that last" }, picture: hero } }, site: { policies: { returns: { en: "14 days" } } } }, pictures: { [hero]: { width: 1200, height: 900 } } });
    expect(JSON.stringify(second)).not.toContain("Only in the first");
    // Looking saves nothing.
    expect(await t.prisma.storeTemplateSettings.count()).toBe(1);
    expect((await drawn(s.storeId)).template).toBe("essential");
  });

  it("changes the template and back, and finds each one's settings as they were left", async () => {
    const s = await store();
    await s.edit(essential, { "home.hero.title": { en: "First words", ar: "" }, "home.highlights.show": false, "site.announcement.text": { en: "Free delivery", ar: "" } });

    expect((await s.choose("showcase")).data).toMatchObject({ current: "showcase", canEdit: true });
    expect(await drawn(s.storeId)).toMatchObject({ template: "showcase", version: showcase.version, settings: { home: { hero: { title: { en: "First words" } } }, site: { announcement: { text: { en: "Free delivery" } } } } });
    // The editor works on the new template at once; one left open on the old one is told.
    expect((await s.edit(essential, { "home.highlights.show": true }, 409)).body.errorCode).toBe("site_out_of_date");
    await s.edit(showcase, { "home.hero.title": { en: "Second words", ar: "" }, "home.hero.turn": false });

    t.clock.advance(1_000);
    await s.choose("essential");
    expect(await drawn(s.storeId)).toMatchObject({ template: "essential", settings: { home: { hero: { title: { en: "First words" } }, highlights: { show: false } } } });
    // The second time nothing is carried: each keeps its own.
    await s.choose("showcase");
    expect(await drawn(s.storeId)).toMatchObject({ settings: { home: { hero: { title: { en: "Second words" }, turn: false } } } });
    // Kept apart from what is the store's.
    for (const row of await t.prisma.storeTemplateSettings.findMany()) expect(row.settings).not.toHaveProperty("site");
    expect(await t.prisma.auditEvent.count({ where: { action: "store.template_changed" } })).toBe(3);
    expect(await t.prisma.auditEvent.findFirst({ where: { action: "store.template_changed" }, orderBy: { occurredAt: "asc" } })).toMatchObject({ targetId: s.storeId, actorId: s.owner.id, before: { template: "essential" }, after: { template: "showcase" } });
  });

  it("lets the preview show a template's own pictures while the store is in another, and still no other file of the workspace", async () => {
    const s = await store();
    const upload = async (name: string) => (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await photo(), name }).expect(201)).body.data.id as string;
    const [story, other] = [await upload("story.png"), await upload("other.png")];
    // Horizon has no place for it (Showcase has the same one, and is handed it the first time it is chosen).
    await s.edit(essential, { "home.story.picture": story });
    await s.choose("horizon");
    const listed = await s.list();
    const of = (key: string) => listed.templates.find((item: { key: string }) => item.key === key);
    expect(of("essential").pictures).toHaveProperty(story);
    expect(of("horizon").pictures).not.toHaveProperty(story);
    const get = (id: string) => t.http().get(`/v1/storefront/store/pictures/${id}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", s.storeId);
    await get(story).expect(200);
    await get(other).expect(404);
  });

  it("gives a store that saved nothing a complete site in the new template, and does nothing for the one it has", async () => {
    const s = await store();
    await s.choose("essential");
    expect(await t.prisma.auditEvent.count({ where: { action: "store.template_changed" } })).toBe(0);
    const changed = (await s.choose("showcase")).data as { templates: Array<{ key: string; saved: boolean }> };
    // Nothing was ever saved in the one it left: there is nothing to adapt from, and the page is told.
    expect(changed.templates.find((item) => item.key === "essential")!.saved).toBe(false);
    expect(changed.templates.find((item) => item.key === "showcase")!.saved).toBe(true);
    expect((await drawn(s.storeId)).settings).toEqual(defaultSettings(showcase));
    expect((await s.choose("no-such-template", 400)).errorCode).toBe("validation_failed");
  });

  it("tells the stores app when the store is public, so its pages are drawn again", async () => {
    const s = await store();
    const owed = () => t.prisma.outboxMessage.count({ where: { kind: "store.changed" } });
    const before = await owed();
    await s.choose("showcase");
    expect(await owed()).toBe(before);
    await t.prisma.store.update({ where: { id: s.storeId }, data: { publishedAt: t.clock.now() } });
    expect((await s.list()).public).toBe(true);
    await s.choose("essential");
    expect(await owed()).toBe(before + 1);
  });

  it("is seen by anyone in the workspace, changed by the owner and admins, and is no other account's", async () => {
    const s = await store();
    const member = await fx.member(s.accountId, [s.workspaceId]);
    const admin = await fx.member(s.accountId, [], "admin-1@example.test", "admin");
    const outsider = await fx.account("owner-2@example.test", ["Other Business"]);
    const path = `${s.base}/store/site/templates`;
    expect((await member.browser.get(path).expect(200)).body.data).toMatchObject({ canEdit: false, current: "essential" });
    expect((await member.browser.put(`${path}/current`, { template: "showcase" }).expect(403)).body.errorCode).toBe("forbidden");
    await outsider.browser.get(path).expect(404);
    await outsider.browser.put(`${path}/current`, { template: "showcase" }).expect(404);
    await admin.browser.put(`${path}/current`, { template: "showcase" }).expect(200);

    await t.setFlag("sites", false);
    expect((await s.browser.get(path).expect(403)).body.errorCode).toBe("sites_closed");
    await t.setFlag("sites", true);
    const none = await fx.account("owner-3@example.test", ["No Store Yet"]);
    expect((await none.browser.get(`/v1/workspaces/${none.workspaces[0]!.id}/store/site/templates`).expect(409)).body.errorCode).toBe("store_not_set_up");
  });

  it("waits for the Web designer: not while a run goes, nor while a proposal is open; a run that was lost stops nothing", async () => {
    const s = await store();
    const run = (over: object) => t.prisma.storeSiteFill.create({ data: { storeId: s.storeId, templateKey: "essential", version: essential.version, status: "done", createdAt: t.clock.now(), ...over } });
    const going = await run({ status: "working" });
    expect((await s.choose("showcase", 409)).errorCode).toBe("site_fill_running");
    await t.prisma.storeSiteFill.update({ where: { id: going.id }, data: { createdAt: new Date(t.clock.now().getTime() - 24 * 60 * 60_000) } });
    const proposed = await run({ proposal: "open", changes: {} });
    expect((await s.choose("showcase", 409)).errorCode).toBe("site_proposal_open");
    await t.prisma.storeSiteFill.update({ where: { id: proposed.id }, data: { proposal: "discarded" } });
    expect((await s.choose("showcase")).data.current).toBe("showcase");
  });
});

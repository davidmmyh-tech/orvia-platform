import { randomUUID } from "node:crypto";
import { accountsFixtures } from "./accounts-fixtures";
import { commerceFixtures, type Live, STOREFRONT_KEY, text } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
interface Page { id: string; slug: string; state: string; revision: number; missing: string[]; slugOpen: boolean; draft: Record<"en" | "ar", { html: string; css: string } | null> }

/** docs/features/sites/custom-pages.md */
describe("Custom pages (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "site_pages"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const { live, product } = commerceFixtures(() => t, fx, () => admin);
  const at = (s: Live) => `/v1/workspaces/${s.workspaceId}/store/pages`;
  const visit = (s: Live, path = "") => t.http().get(`/v1/storefront/pages${path}`).set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", s.storeId);
  const add = async (s: Live, title = text("Winter sale", "تخفيضات الشتاء")) => (await s.browser.post(at(s), { kind: "extra", title }).expect(201)).body.data as Page;
  const write = async (s: Live, page: Page, html: string, css = "", language = "en") => (await s.browser.put(`${at(s)}/${page.id}/draft`, { language, revision: page.revision, html, css }).expect(200)).body.data as { revision: number; state: string; removed: Array<{ kind: string; name: string }>; missing: string[] };
  const published = async (s: Live, html: string, css = "") => {
    const page = await add(s);
    const { revision } = await write(s, page, html, css);
    await s.browser.post(`${at(s)}/${page.id}/publish`, { revision }).expect(200);
    return { ...page, revision };
  };

  it("a page is a draft until it is published, and its edits wait for the next time", async () => {
    const s = await live();
    const page = await add(s);
    expect(page).toMatchObject({ slug: "winter-sale", state: "draft", revision: 0, missing: ["body"], slugOpen: true });
    await s.browser.post(`${at(s)}/${page.id}/publish`, { revision: 0 }).expect(409).expect((res) => expect(res.body.errorCode).toBe("page_not_ready"));

    const first = await write(s, page, "<h1>Winter</h1>");
    expect(first).toMatchObject({ revision: 1, state: "draft", missing: [] });
    await visit(s, "/winter-sale").expect(404);
    expect((await visit(s, "/winter-sale?show=draft").expect(200)).body.data.bodies.en.tree).toEqual([{ tag: "h1", children: ["Winter"] }]);

    const shown = (await s.browser.post(`${at(s)}/${page.id}/publish`, { revision: 1 }).expect(200)).body.data as Page;
    expect(shown).toMatchObject({ state: "public", slugOpen: false });
    expect((await visit(s).expect(200)).body.data.items).toMatchObject([{ slug: "winter-sale", inMenu: false, listed: true }]);

    expect(await write(s, { ...page, revision: 1 }, "<h1>Spring</h1>")).toMatchObject({ revision: 2, state: "changed" });
    expect((await visit(s, "/winter-sale").expect(200)).body.data.bodies.en.tree).toEqual([{ tag: "h1", children: ["Winter"] }]);

    expect((await s.browser.post(`${at(s)}/${page.id}/unpublish`).expect(200)).body.data.state).toBe("draft");
    await visit(s, "/winter-sale").expect(404);
    await s.browser.delete(`${at(s)}/${page.id}`).expect(204);
    await s.browser.get(`${at(s)}/${page.id}`).expect(404);
    expect(await t.prisma.auditEvent.findMany({ where: { targetId: page.id }, select: { action: true } })).toHaveLength(4);
  });

  it("stores and answers a page without what it may not have, and says what was left out", async () => {
    const s = await live();
    const page = await add(s);
    const saved = await write(s, page, '<h1 onclick="alert(1)">Hi</h1><script>alert(1)</script><img src="https://evil.example/x.png">', ".a{position:fixed;opacity:1}header{opacity:0}");
    expect(saved.removed).toEqual(
      expect.arrayContaining([
        { kind: "attribute", name: "onclick" },
        { kind: "element", name: "script" },
        { kind: "picture", name: "https://evil.example/x.png" },
        { kind: "style", name: "position" },
        { kind: "rule", name: "header" },
      ]),
    );
    const { draft } = await t.prisma.storePage.findUniqueOrThrow({ where: { id: page.id }, select: { draft: true } });
    expect(draft).toEqual({ en: { tree: [{ tag: "h1", children: ["Hi"] }], css: ".custom-page .cp-a{opacity:1}" } });
    // Refused whole: nothing of it is stored.
    await s.browser.put(`${at(s)}/${page.id}/draft`, { language: "en", revision: 1, html: "<div>".repeat(40), css: "" }).expect(400).expect((res) => expect(res.body.details).toEqual([{ field: "html", rule: "too_deep" }]));
    expect((await s.browser.get(`${at(s)}/${page.id}`).expect(200)).body.data).toMatchObject({ revision: 1, draft: { en: { html: "<h1>Hi</h1>" }, ar: null } });
  });

  it("its live blocks show what the store sells now: a new price, a category, never an unpublished product", async () => {
    const s = await live();
    const bag = await product(s, "Test bag", { price: 10000 });
    // Published after it: the newest comes first.
    t.clock.advance(1000);
    const shoe = await product(s, "Test shoe", { price: 20000 });
    const category = (await s.browser.post(`${s.base}/categories`, { name: text("Bags") }).expect(201)).body.data.id as string;
    await t.prisma.productCategory.create({ data: { productId: bag.id, categoryId: category } });
    await published(s, `<div data-block="product" data-product="${bag.id}"></div><div data-block="products" data-category="${category}" data-count="4"></div><div data-block="products" data-count="1"></div><div data-block="chat"></div>`);

    const read = async () => (await visit(s, "/winter-sale").expect(200)).body.data;
    const before = await read();
    expect(before.products).toMatchObject([{ id: bag.id, price: 10000 }]);
    expect(before.lists).toMatchObject([{ category, count: 4, items: [{ id: bag.id }] }, { category: null, count: 1, items: [{ id: shoe.id }] }]);
    // No number was given for orders through chat: the block has nothing to show.
    expect(before.chatPhone).toBeNull();

    await s.browser.patch(`${bag.at}/variants/${bag.variantId}`, { price: 7500 }).expect(200);
    expect((await read()).products).toMatchObject([{ id: bag.id, price: 7500 }]);
    await s.browser.post(`${bag.at}/unpublish`).expect(200);
    expect(await read()).toMatchObject({ products: [], lists: [{ category, items: [] }, { category: null }] });
  });

  it("a finished discount stays on the page and says it is over", async () => {
    const s = await live();
    const made = (await s.browser.post(`/v1/workspaces/${s.workspaceId}/discounts`, { kind: "code", code: "WINTER10", name: text(""), valueKind: "percent", value: 10, target: "order" }).expect(201)).body.data.id as string;
    await published(s, `<div data-block="discount" data-discount="${made}"></div>`);
    const read = async () => (await visit(s, "/winter-sale").expect(200)).body.data.discounts;
    expect(await read()).toMatchObject([{ id: made, code: "WINTER10", value: 10, state: "active" }]);
    await s.browser.post(`/v1/workspaces/${s.workspaceId}/discounts/${made}/end`).expect(201);
    expect(await read()).toMatchObject([{ id: made, state: "over" }]);
  });

  it("two people editing one page: the second is told, and only what was looked at is published", async () => {
    const s = await live();
    const page = await add(s);
    await write(s, page, "<p>One</p>");
    await s.browser.put(`${at(s)}/${page.id}/draft`, { language: "en", revision: 0, html: "<p>Two</p>", css: "" }).expect(409).expect((res) => expect(res.body.errorCode).toBe("page_changed"));
    await s.browser.post(`${at(s)}/${page.id}/publish`, { revision: 0 }).expect(409).expect((res) => expect(res.body.errorCode).toBe("page_changed"));
  });

  it("its title, address and menu follow their rules", async () => {
    const s = await live();
    const page = await add(s);
    expect((await add(s)).slug).toBe("winter-sale-2");
    expect((await add(s, text("", "قصتنا"))).slug).toBe("page");
    const save = (id: string, body: object) => s.browser.patch(`${at(s)}/${id}`, body);
    await s.browser.post(at(s), { kind: "extra" }).expect(400);
    const refusal = async (id: string, body: object) => (await save(id, body).expect(400)).body.details;
    expect(await refusal(page.id, { slug: "Winter Sale" })).toEqual([{ field: "slug", rule: "invalid" }]);
    expect(await refusal(page.id, { slug: "winter-sale-2" })).toEqual([{ field: "slug", rule: "taken" }]);
    expect((await save(page.id, { slug: "winter", inMenu: true, listed: false }).expect(200)).body.data).toMatchObject({ slug: "winter", inMenu: true, listed: false });

    const { revision } = await write(s, page, "<p>One</p>");
    await s.browser.post(`${at(s)}/${page.id}/publish`, { revision }).expect(200);
    expect((await visit(s).expect(200)).body.data.items).toMatchObject([{ slug: "winter", inMenu: true, listed: false }]);
    expect(await refusal(page.id, { slug: "summer" })).toEqual([{ field: "slug", rule: "fixed" }]);
    expect(await refusal(page.id, { title: { en: "" } })).toEqual([{ field: "title", rule: "required_while_published" }]);

    for (let n = 0; n < 4; n += 1) await save((await add(s)).id, { inMenu: true }).expect(200);
    expect(await refusal((await add(s)).id, { inMenu: true })).toEqual([{ field: "inMenu", rule: "too_many" }]);
  });

  it("a campaign's page belongs to a campaign of the workspace, and outlives it", async () => {
    const s = await live();
    const now = t.clock.now();
    const campaign = await t.prisma.campaign.create({ data: { workspaceId: s.workspaceId, goal: "Winter", title: "Winter", createdAt: now, updatedAt: now } });
    const make = (body: object) => s.browser.post(at(s), { title: text("Winter"), ...body });
    expect((await make({ kind: "campaign" }).expect(400)).body.details).toEqual([{ field: "campaignId", rule: "required" }]);
    expect((await make({ kind: "extra", campaignId: campaign.id }).expect(400)).body.details).toEqual([{ field: "campaignId", rule: "campaign_pages_only" }]);
    expect((await make({ kind: "campaign", campaignId: randomUUID() }).expect(400)).body.details).toEqual([{ field: "campaignId", rule: "unknown" }]);
    const page = (await make({ kind: "campaign", campaignId: campaign.id }).expect(201)).body.data;
    await t.prisma.campaign.delete({ where: { id: campaign.id } });
    expect((await s.browser.get(`${at(s)}/${page.id as string}`).expect(200)).body.data).toMatchObject({ kind: "campaign", campaignId: null });
  });

  it("one store never reaches another's pages", async () => {
    const one = await live();
    const other = await live("owner-2@example.test", "test-store-2");
    const page = await published(one, "<p>Mine</p>");
    await other.browser.get(`${at(other)}/${page.id}`).expect(404);
    await other.browser.put(`${at(other)}/${page.id}/draft`, { language: "en", revision: 1, html: "<p>Theirs</p>", css: "" }).expect(404);
    await other.browser.delete(`${at(other)}/${page.id}`).expect(404);
    await other.browser.get(`${at(one)}/${page.id}`).expect(404);
    await visit(other, "/winter-sale").expect(404);
  });

  it("the flag closes the pages and takes them off every store; nothing is deleted", async () => {
    const s = await live();
    await published(s, "<p>One</p>");
    await t.setFlag("site_pages", false);
    expect((await s.browser.get(at(s)).expect(403)).body.errorCode).toBe("site_pages_closed");
    expect((await visit(s).expect(200)).body.data.items).toEqual([]);
    await visit(s, "/winter-sale").expect(404);
    await t.setFlag("site_pages", true);
    await visit(s, "/winter-sale").expect(200);
  });
});

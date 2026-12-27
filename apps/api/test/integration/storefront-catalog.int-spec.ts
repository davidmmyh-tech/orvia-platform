import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import sharp from "sharp";
import { FILE_STORAGE, type FileStorage } from "@/infra/providers/storage/file-storage.port";
import { SitesCache, StorePictures, SYNC_PICTURES_QUEUE } from "@/modules/core/sites/sites.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const KEY = "test-storefront-internal-key-current-not-real";
const FACTS = { languages: ["en", "ar"], defaultLanguage: "en" };
const png = () => sharp({ create: { width: 800, height: 600, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
const text = (en: string, ar = "") => ({ en, ar });
const doc = (...content: object[]) => ({ type: "doc", content });

/** docs/features/commerce/storefront-catalog.md */
describe("A store's catalog for its visitors (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief"]) await t.setFlag(flag, true);
    await queue().obliterate({ force: true });
    for (const key of await storage().list("")) await storage().delete(key);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const storage = () => t.app.get<FileStorage>(FILE_STORAGE, { strict: false });
  const queue = () => t.app.get<Queue>(getQueueToken(SYNC_PICTURES_QUEUE), { strict: false });
  const queued = async () => (await queue().getJobs(["waiting", "delayed", "prioritized"])).map((job) => job.data.storeId as string);
  const asStore = (storeId: string, path: string, shopperIp?: string) => {
    const call = t.http().get(`/v1/storefront/catalog${path}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId);
    return shopperIp ? call.set("x-orvistra-shopper-ip", shopperIp) : call;
  };
  const read = async (storeId: string, path: string) => (await asStore(storeId, path).expect(200)).body.data;

  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const storeId = (await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug }).expect(200)).body.data.id as string;
    const base = `/v1/workspaces/${workspaceId}/catalog`;
    return { ...a, workspaceId, storeId, base };
  }
  type Store = Awaited<ReturnType<typeof store>>;
  const picture = async (s: Store, name: string) => (await s.browser.upload(`/v1/workspaces/${s.workspaceId}/files`, { kind: "photo" }, { bytes: await png(), name, type: "image/png" }).expect(201)).body.data.id as string;
  /** A product with one variant, priced and counted, and published unless told not to. */
  async function product(s: Store, title: { en: string; ar?: string }, more: { price?: number; salePrice?: number; stock?: number; sku?: string; publish?: boolean; patch?: object } = {}) {
    const made = (await s.browser.post(`${s.base}/products`, { title }).expect(201)).body.data;
    await s.browser.patch(`${s.base}/products/${made.id as string}/variants/${made.variants[0].id as string}`, { price: more.price ?? 10000, salePrice: more.salePrice ?? null, stock: more.stock ?? 5, ...(more.sku ? { sku: more.sku } : {}) }).expect(200);
    if (more.patch) await s.browser.patch(`${s.base}/products/${made.id as string}`, more.patch).expect(200);
    if (more.publish !== false) await s.browser.post(`${s.base}/products/${made.id as string}/publish`).expect(200);
    // Each product is published a moment after the last, so "newest first" has one answer.
    t.clock.advance(1_000);
    return { id: made.id as string, key: (made.id as string).slice(0, 8), slug: made.slug as string, variantId: made.variants[0].id as string };
  }
  const titles = (page: { items: Array<{ title: { en: string } }> }) => page.items.map((item) => item.title.en);

  it("shows only published products that are not archived, with what each sells at and never a cost, a SKU or a stock number", async () => {
    const s = await store();
    const bag = await product(s, { en: "Test bag", ar: "حقيبة اختبار" }, { price: 10000, salePrice: 8000, stock: 3, sku: "TEST-BAG-1" });
    await s.browser.patch(`${s.base}/products/${bag.id}/variants/${bag.variantId}`, { cost: 4000 }).expect(200);
    await product(s, { en: "Test draft" }, { publish: false });
    const gone = await product(s, { en: "Test archived" });
    await s.browser.post(`${s.base}/products/${gone.id}/archive`).expect(200);
    const sold = await product(s, { en: "Test sold out" }, { stock: 0 });

    const page = await read(s.storeId, "/products");
    expect(titles(page)).toEqual(["Test sold out", "Test bag"]);
    expect(page).toMatchObject({ total: 2, page: 1, pages: 1, pictureFacts: {} });
    expect(page.items[1]).toEqual({ id: bag.id, key: bag.key, slug: "test-bag", title: text("Test bag", "حقيبة اختبار"), coverFileId: null, coverAlt: text(""), price: 8000, compareAt: 10000, from: false, available: true, featured: false, buyVariantId: bag.variantId });
    // Out of stock stays in the list, marked.
    expect(page.items[0]).toMatchObject({ id: sold.id, price: 10000, compareAt: null, available: false, buyVariantId: null });

    const one = await read(s.storeId, `/products/${bag.key}`);
    expect(one).toMatchObject({ id: bag.id, key: bag.key, slug: "test-bag", options: [], pictures: [], specs: [], sections: [], categories: [], others: [] });
    expect(one.variants).toEqual([{ id: bag.variantId, valueIds: [], price: 8000, compareAt: 10000, available: true, pictureFileId: null }]);
    expect(JSON.stringify(one)).not.toMatch(/TEST-BAG-1|4000|"stock"|"cost"|"sku"/);

    expect((await asStore(s.storeId, `/products/${gone.key}`).expect(404)).body.errorCode).toBe("not_found");
    expect((await asStore(s.storeId, "/products/not-a-key").expect(404)).body.errorCode).toBe("not_found");
    expect((await read(s.storeId, "")).products).toBe(2);
  });

  it("answers a product whole: options and variants in order, specs, formatted sections, pictures and others from its categories", async () => {
    const s = await store();
    const category = (await s.browser.post(`${s.base}/categories`, { name: text("Bags", "حقائب") }).expect(201)).body.data;
    const fit = (await s.browser.post(`${s.base}/specs`, { name: text("Fit"), type: "choice", filterable: true, choices: [{ label: text("Slim") }, { label: text("Loose") }] }).expect(201)).body.data;
    const weight = (await s.browser.post(`${s.base}/specs`, { name: text("Weight"), type: "number" }).expect(201)).body.data;
    const front = await picture(s, "front.png");
    const inside = await picture(s, "inside.png");

    const made = (await s.browser.post(`${s.base}/products`, { title: text("Test tote") }).expect(201)).body.data;
    const at = `${s.base}/products/${made.id as string}`;
    const withOptions = (await s.browser.put(`${at}/options`, { options: [{ name: text("Size", "المقاس"), values: [{ label: text("S") }, { label: text("M") }] }] }).expect(200)).body.data;
    // A new option gives the one variant its first value; the other combination is added.
    const both = (await s.browser.post(`${at}/variants`, { valueIds: [withOptions.options[0].values[1].id] }).expect(201)).body.data;
    const [small, medium] = both.variants as Array<{ id: string; values: Array<{ valueId: string }> }>;
    await s.browser.patch(`${at}/variants/${small!.id}`, { price: 10000, stock: 2 }).expect(200);
    await s.browser.patch(`${at}/variants/${medium!.id}`, { price: 12000, stock: 0 }).expect(200);
    await s.browser.patch(at, { description: text("A test tote."), pictures: [{ fileId: front, alt: text("Front") }], categoryIds: [category.id] }).expect(200);
    await s.browser.put(`${at}/specs`, { specs: [{ specId: fit.id, choiceId: fit.choices[1].id }, { specId: weight.id, number: 250.5 }] }).expect(200);
    await s.browser.put(`${at}/sections`, { sections: [{ title: text("Care"), content: { en: doc({ type: "paragraph", content: [{ type: "text", text: "Wipe clean." }] }, { type: "image", attrs: { fileId: inside, alt: "Inside" } }) } }, { title: text("Empty") }] }).expect(200);
    await s.browser.post(`${at}/publish`).expect(200);
    t.clock.advance(1_000);
    const other = await product(s, { en: "Test other" }, { patch: { categoryIds: [category.id] } });
    await product(s, { en: "Test elsewhere" });

    const one = await read(s.storeId, `/products/${(made.id as string).slice(0, 8)}`);
    expect(one.options).toEqual([{ id: withOptions.options[0].id, name: text("Size", "المقاس"), values: withOptions.options[0].values }]);
    expect(one.variants).toEqual([
      { id: small!.id, valueIds: [small!.values[0]!.valueId], price: 10000, compareAt: null, available: true, pictureFileId: null },
      { id: medium!.id, valueIds: [medium!.values[0]!.valueId], price: 12000, compareAt: null, available: false, pictureFileId: null },
    ]);
    expect(one.categories).toEqual([{ slug: "bags", name: text("Bags", "حقائب") }]);
    expect(one.pictures).toEqual([{ fileId: front, alt: text("Front") }]);
    expect(one.specs).toEqual([
      { id: fit.id, name: text("Fit"), text: text("Loose"), number: null },
      { id: weight.id, name: text("Weight"), text: null, number: 250.5 },
    ]);
    // A section written in neither language is left out; a section's picture is one the page may show.
    expect(one.sections).toHaveLength(1);
    expect(one.sections[0]).toMatchObject({ title: text("Care"), content: { en: { type: "doc" }, ar: null } });
    expect(one.others.map((card: { id: string }) => card.id)).toEqual([other.id]);
    expect(Object.keys(one.pictureFacts).sort()).toEqual([front, inside].sort());
    expect(one.pictureFacts[front]).toEqual({ width: 800, height: 600 });

    // The list says "from" when variants differ, and names the cover.
    const page = await read(s.storeId, "/products?category=bags");
    expect(titles(page)).toEqual(["Test other", "Test tote"]);
    expect(page.items[1]).toMatchObject({ price: 10000, from: true, available: true, coverFileId: front, coverAlt: text("Front") });
    expect(Object.keys(page.pictureFacts)).toEqual([front]);

    // The store's pages may ask for a shown product's pictures, and for no other file of the workspace.
    const unused = await picture(s, "unused.png");
    const bytes = (path: string) => t.http().get(`/v1/storefront/store/pictures/${path}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", s.storeId);
    await bytes(front).expect(200);
    await bytes(inside).expect(200);
    await bytes(unused).expect(404);
    await s.browser.post(`${at}/unpublish`).expect(200);
    await bytes(front).expect(404);
  });

  it("narrows a list by category, price and a spec's choice, sorts it, and pages it", async () => {
    const s = await store();
    const bags = (await s.browser.post(`${s.base}/categories`, { name: text("Bags") }).expect(201)).body.data;
    await s.browser.post(`${s.base}/categories`, { name: text("Empty") }).expect(201);
    const fit = (await s.browser.post(`${s.base}/specs`, { name: text("Fit"), type: "choice", filterable: true, choices: [{ label: text("Slim") }, { label: text("Loose") }] }).expect(201)).body.data;
    await s.browser.post(`${s.base}/specs`, { name: text("Material"), type: "text" }).expect(201);
    const [slim, loose] = fit.choices as Array<{ id: string }>;
    const withFit = async (id: string, choiceId: string) => s.browser.put(`${s.base}/products/${id}/specs`, { specs: [{ specId: fit.id, choiceId }] }).expect(200);

    const cheap = await product(s, { en: "Test cheap" }, { price: 5000, patch: { categoryIds: [bags.id] } });
    const mid = await product(s, { en: "Test mid" }, { price: 9000, salePrice: 7000, patch: { categoryIds: [bags.id] } });
    const dear = await product(s, { en: "Test dear" }, { price: 20000, patch: { featured: true } });
    await withFit(cheap.id, slim!.id);
    await withFit(mid.id, loose!.id);
    await withFit(dear.id, loose!.id);

    // The catalog names what a list is narrowed by: categories with something to show, and choices only.
    const catalog = await read(s.storeId, "");
    expect(catalog).toMatchObject({ currency: "EGP", minorUnits: 2, products: 3 });
    expect(catalog.categories).toEqual([{ id: bags.id, slug: "bags", name: text("Bags"), products: 2 }]);
    expect(catalog.filters).toEqual([{ id: fit.id, name: text("Fit"), choices: fit.choices }]);

    // Featured first, then the newest.
    expect(titles(await read(s.storeId, "/products"))).toEqual(["Test dear", "Test mid", "Test cheap"]);
    expect(titles(await read(s.storeId, "/products?sort=newest"))).toEqual(["Test dear", "Test mid", "Test cheap"]);
    // By what each sells at now: the sale price counts.
    expect(titles(await read(s.storeId, "/products?sort=price_asc"))).toEqual(["Test cheap", "Test mid", "Test dear"]);
    expect(titles(await read(s.storeId, "/products?sort=price_desc"))).toEqual(["Test dear", "Test mid", "Test cheap"]);
    expect(titles(await read(s.storeId, "/products?category=bags&sort=price_asc"))).toEqual(["Test cheap", "Test mid"]);
    expect(titles(await read(s.storeId, "/products?priceMin=6000&priceMax=7000"))).toEqual(["Test mid"]);
    expect(titles(await read(s.storeId, `/products?spec=${fit.id}:${loose!.id}&sort=price_asc`))).toEqual(["Test mid", "Test dear"]);
    expect(titles(await read(s.storeId, `/products?spec=${fit.id}:${loose!.id}&spec=${fit.id}:${slim!.id}`))).toHaveLength(3);
    expect(titles(await read(s.storeId, `/products?category=bags&spec=${fit.id}:${loose!.id}`))).toEqual(["Test mid"]);
    // A pair that names nothing narrows nothing; a page past the end is empty and still says how many there are.
    expect(titles(await read(s.storeId, "/products?spec=nonsense"))).toHaveLength(3);
    expect(await read(s.storeId, "/products?page=3")).toMatchObject({ items: [], total: 3, page: 3, pages: 1 });

    expect((await asStore(s.storeId, "/products?category=no-such").expect(404)).body.errorCode).toBe("not_found");
    expect((await asStore(s.storeId, "/products?sort=cheapest").expect(400)).body.errorCode).toBe("validation_failed");
    expect((await asStore(s.storeId, "/products?priceMin=-1").expect(400)).body.errorCode).toBe("validation_failed");
  });

  it("searches titles in both languages and SKUs, forgives a slip, and is limited per shopper", async () => {
    const s = await store();
    await product(s, { en: "Leather wallet", ar: "محفظة جلدية" }, { sku: "WAL-001" });
    await product(s, { en: "Canvas backpack", ar: "حقيبة ظهر" }, { sku: "BAG-777" });
    await product(s, { en: "Leather hidden" }, { publish: false });
    const find = async (q: string, more = "") => titles(await read(s.storeId, `/search?q=${encodeURIComponent(q)}${more}`));

    expect(await find("leather")).toEqual(["Leather wallet"]);
    expect(await find("WALLET")).toEqual(["Leather wallet"]);
    expect(await find("محفظة")).toEqual(["Leather wallet"]);
    expect(await find("حقيبة")).toEqual(["Canvas backpack"]);
    expect(await find("bag-777")).toEqual(["Canvas backpack"]);
    // A slip of the finger still finds it; no stemming is promised.
    expect(await find("backpak")).toEqual(["Canvas backpack"]);
    // What was typed is letters, not a pattern.
    expect(await find("%")).toEqual([]);
    expect(await find("a_")).toEqual([]);
    expect(await find("l")).toEqual([]);
    expect(await find("leather", "&priceMin=20000")).toEqual([]);
    expect((await asStore(s.storeId, "/search").expect(400)).body.errorCode).toBe("validation_failed");

    // One shopper's searches in one store; a page drawn for no one is not counted.
    for (let at = 0; at < 30; at += 1) await asStore(s.storeId, "/search?q=leather", "203.0.113.7").expect(200);
    expect((await asStore(s.storeId, "/search?q=leather", "203.0.113.7").expect(429)).body.errorCode).toBe("rate_limited");
    await asStore(s.storeId, "/search?q=leather", "203.0.113.8").expect(200);
  });

  it("finds a product by its key whatever its slug says, and lists the addresses a sitemap needs", async () => {
    const s = await store();
    const bags = (await s.browser.post(`${s.base}/categories`, { name: text("Bags") }).expect(201)).body.data;
    await s.browser.post(`${s.base}/categories`, { name: text("Empty") }).expect(201);
    const bag = await product(s, { en: "Test bag" }, { patch: { categoryIds: [bags.id] } });
    await product(s, { en: "Test draft" }, { publish: false });
    await s.browser.patch(`${s.base}/products/${bag.id}`, { slug: "renamed-bag" }).expect(200);

    // The key alone finds it; the answer says the slug it has now, for the sites app to send an old address on.
    expect(await read(s.storeId, `/products/${bag.key}`)).toMatchObject({ id: bag.id, slug: "renamed-bag" });
    const addresses = await read(s.storeId, "/addresses");
    expect(addresses.products).toEqual([{ key: bag.key, slug: "renamed-bag", updatedAt: expect.any(String) }]);
    expect(addresses.categories).toEqual([{ slug: "bags", updatedAt: expect.any(String) }]);
  });

  it("hands a home page its shelves: a category each, and what is on sale by a price or by a discount that applies by itself", async () => {
    const s = await store();
    const category = async (name: string) => (await s.browser.post(`${s.base}/categories`, { name: text(name) }).expect(201)).body.data.id as string;
    const [bags, belts] = [await category("Bags"), await category("Belts")];
    await category("Empty");
    const cut = await product(s, { en: "Test cut" }, { price: 10000, salePrice: 7500, patch: { categoryIds: [bags] } });
    const plain = await product(s, { en: "Test plain" }, { patch: { categoryIds: [bags, belts] } });
    await product(s, { en: "Test draft" }, { publish: false, salePrice: 5000, patch: { categoryIds: [bags] } });

    const shelves = await read(s.storeId, "/shelves");
    expect(shelves.shelves.map((shelf: { category: string; items: [] }) => [shelf.category, titles(shelf)])).toEqual([["bags", ["Test plain", "Test cut"]], ["belts", ["Test plain"]]]);
    expect(titles({ items: shelves.offers })).toEqual(["Test cut"]);
    expect((await read(s.storeId, "")).onSale).toBe(1);
    expect(titles(await read(s.storeId, "/products?onSale=true"))).toEqual(["Test cut"]);
    expect(titles(await read(s.storeId, "/products?onSale=true&category=belts"))).toEqual([]);

    // A discount its page shows puts a product on sale too, for as long as it runs.
    await s.browser.post(`/v1/workspaces/${s.workspaceId}/discounts`, { kind: "automatic", name: text("Belts"), valueKind: "percent", value: 10, target: "products", productIds: [plain.id] }).expect(201);
    expect((await read(s.storeId, "")).onSale).toBe(2);
    expect(titles(await read(s.storeId, "/products?onSale=true"))).toEqual(["Test plain", "Test cut"]);
    expect((await read(s.storeId, "/shelves")).offers[0]).toMatchObject({ id: plain.id, price: 9000, compareAt: 10000 });
    expect(cut.id).toEqual(expect.any(String));
  });

  it("never answers another store's products, by list, search, key or category", async () => {
    const a = await store();
    const b = await store("owner-2@example.test", "test-store-2");
    const category = (await a.browser.post(`${a.base}/categories`, { name: text("Bags") }).expect(201)).body.data;
    const bag = await product(a, { en: "Test bag" }, { patch: { categoryIds: [category.id] } });

    expect((await read(b.storeId, "/products")).items).toEqual([]);
    expect((await read(b.storeId, "/search?q=test")).items).toEqual([]);
    expect((await read(b.storeId, "")).categories).toEqual([]);
    await asStore(b.storeId, `/products/${bag.key}`).expect(404);
    await asStore(b.storeId, "/products?category=bags").expect(404);
    expect((await read(b.storeId, "/addresses")).products).toEqual([]);
    expect(await read(b.storeId, "/shelves")).toMatchObject({ shelves: [], offers: [] });
    // Without the internal key nothing answers.
    expect((await t.http().get("/v1/storefront/catalog/products").set("x-orvistra-store-id", a.storeId).expect(401)).body.errorCode).toBe("unauthorized");
  });

  it("gives a public store's product pictures public copies, and tells the sites app when the catalog changes", async () => {
    const s = await store();
    const front = await picture(s, "front.png");
    const bag = await product(s, { en: "Test bag" }, { patch: { pictures: [{ fileId: front }] } });
    const draft = await product(s, { en: "Test draft" }, { publish: false, patch: { pictures: [{ fileId: await picture(s, "draft.png") }] } });
    const clear = jest.spyOn(t.app.get(SitesCache, { strict: false }), "clear").mockResolvedValue();

    // A draft store: nothing is cleared, nothing is copied.
    await s.browser.patch(`${s.base}/products/${bag.id}`, { featured: true }).expect(200);
    expect(clear).not.toHaveBeenCalled();
    expect(await queued()).toEqual([]);
    expect(await t.app.get(StorePictures).sync(s.storeId)).toEqual({ made: 0, removed: 0 });

    await t.prisma.store.update({ where: { id: s.storeId }, data: { publishedAt: t.clock.now() } });
    // The page is drawn before the worker ran: the picture comes through the API, and the worker is asked.
    expect((await read(s.storeId, `/products/${bag.key}`)).pictureFacts[front].copies).toBeUndefined();
    expect(await queued()).toEqual([s.storeId]);
    // Only the shown product's picture is copied, in the set widths, never enlarged.
    expect(await t.app.get(StorePictures).sync(s.storeId)).toEqual({ made: 1, removed: 0 });
    expect((await read(s.storeId, `/products/${bag.key}`)).pictureFacts[front].copies).toEqual({ version: "v1", names: ["320.webp", "640.webp", "800.webp"] });
    expect((await read(s.storeId, "/products")).pictureFacts[front].copies.names).toHaveLength(3);
    expect((await storage().list("public/")).every((key) => key.includes(front))).toBe(true);

    // A change through any catalog route tells the sites app; a read does not.
    clear.mockClear();
    await queue().obliterate({ force: true });
    await s.browser.get(`${s.base}/products`).expect(200);
    expect(clear).not.toHaveBeenCalled();
    await s.browser.patch(`${s.base}/products/${bag.id}/variants/${bag.variantId}`, { price: 9000 }).expect(200);
    expect(clear).toHaveBeenCalledWith(s.storeId, ["test-store-1"], []);
    expect(await queued()).toEqual([s.storeId]);
    // A refused change tells nobody.
    clear.mockClear();
    await s.browser.patch(`${s.base}/products/${bag.id}/variants/${bag.variantId}`, { price: -5 }).expect(400);
    expect(clear).not.toHaveBeenCalled();

    // Taken off the store: its copies go, and the draft's picture never had any.
    await s.browser.post(`${s.base}/products/${bag.id}/unpublish`).expect(200);
    expect(await t.app.get(StorePictures).sync(s.storeId)).toEqual({ made: 0, removed: 1 });
    expect(draft.id).toEqual(expect.any(String));
  });
});

import sharp from "sharp";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const FACTS = { slug: "test-store-1", country: "EG", languages: ["en", "ar"], defaultLanguage: "en" };
const png = () => sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
const text = (en: string, ar = "") => ({ en, ar });

/** docs/features/commerce/catalog.md */
describe("A store's catalog (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief"]) await t.setFlag(flag, true);
  });
  afterAll(() => t.app.close());

  /** An account whose first workspace has a store with an address and a currency. */
  async function store(email = "owner-1@example.test", slug = "test-store-1", currency: string | null = "EGP") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const storeId = (await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug }).expect(200)).body.data.id as string;
    const base = `/v1/workspaces/${workspaceId}/catalog`;
    if (currency) await a.browser.put(base, { currency }).expect(200);
    return { ...a, workspaceId, storeId, base };
  }
  type Store = Awaited<ReturnType<typeof store>>;
  const create = async (s: Store, title = "Test product 1") => (await s.browser.post(`${s.base}/products`, { title: { en: title } }).expect(201)).body.data;
  const product = async (s: Store, id: string) => (await s.browser.get(`${s.base}/products/${id}`).expect(200)).body.data;
  const variant = async (s: Store, productId: string, variantId: string, body: object, status = 200) => (await s.browser.patch(`${s.base}/products/${productId}/variants/${variantId}`, body).expect(status)).body;
  const options = async (s: Store, productId: string, body: object, status = 200) => (await s.browser.put(`${s.base}/products/${productId}/options`, body).expect(status)).body;
  const rules = (body: { details?: Array<{ field: string; rule: string }> }) => (body.details ?? []).map((detail) => `${detail.field}:${detail.rule}`);
  const sizeAndColour = { options: [{ name: text("Size", "المقاس"), values: [{ label: text("S") }, { label: text("M") }] }, { name: text("Colour"), values: [{ label: text("Red") }, { label: text("Blue") }] }] };

  describe("the catalog's settings", () => {
    it("starts with no currency and suggests the country's; the owner chooses, and it is fixed once a product has a price", async () => {
      const s = await store("owner-1@example.test", "test-store-1", null);
      expect((await s.browser.get(s.base).expect(200)).body.data).toEqual({ currency: null, minorUnits: 2, suggestedCurrency: "EGP", currencyOpen: true, lowStock: null, textInAll: false, languages: ["en", "ar"], canManage: true, products: 0 });
      expect(rules((await s.browser.put(s.base, { currency: "ZZZ" }).expect(400)).body)).toEqual(["currency:unknown"]);
      expect((await s.browser.put(s.base, { currency: "kwd", lowStock: 3, textInAll: true }).expect(200)).body.data).toMatchObject({ currency: "KWD", minorUnits: 3, lowStock: 3, textInAll: true });
      const [event] = await t.prisma.auditEvent.findMany({ where: { action: "catalog.settings_changed" } });
      expect(event).toMatchObject({ targetType: "store", targetId: s.storeId, before: { currency: null, lowStock: null, textInAll: false }, after: { currency: "KWD", lowStock: 3, textInAll: true, workspaceId: s.workspaceId } });

      const made = await create(s);
      await variant(s, made.id, made.variants[0].id, { price: 1500 });
      expect((await s.browser.get(s.base).expect(200)).body.data).toMatchObject({ currencyOpen: false, products: 1 });
      expect(rules((await s.browser.put(s.base, { currency: "EGP" }).expect(400)).body)).toEqual(["currency:fixed"]);
      // The other settings still change, and null clears the low-stock number.
      expect((await s.browser.put(s.base, { lowStock: null }).expect(200)).body.data).toMatchObject({ currency: "KWD", lowStock: null });
    });

    it("is read by a member and changed only by the owner and admins; a store with no address has no catalog", async () => {
      const s = await store();
      const member = await fx.member(s.accountId, [s.workspaceId]);
      expect((await member.browser.get(s.base).expect(200)).body.data).toMatchObject({ currency: "EGP", canManage: false });
      expect((await member.browser.put(s.base, { lowStock: 2 }).expect(403)).body.errorCode).toBe("forbidden");
      // A member manages products all the same.
      await member.browser.post(`${s.base}/products`, { title: { en: "Test product 2" } }).expect(201);

      const bare = await fx.account("owner-2@example.test", ["Test Business 2"]);
      const none = `/v1/workspaces/${bare.workspaces[0]!.id}/catalog`;
      expect((await bare.browser.get(none).expect(409)).body.errorCode).toBe("store_not_set_up");
      expect((await bare.browser.post(`${none}/products`, { title: { en: "Test" } }).expect(409)).body.errorCode).toBe("store_not_set_up");
    });

    it("is closed with the flag off", async () => {
      const s = await store();
      await t.setFlag("sites", false);
      expect((await s.browser.get(s.base).expect(403)).body.errorCode).toBe("sites_closed");
      expect((await s.browser.get(`${s.base}/products`).expect(403)).body.errorCode).toBe("sites_closed");
      expect((await s.browser.get(`${s.base}/categories`).expect(403)).body.errorCode).toBe("sites_closed");
    });
  });

  describe("a product", () => {
    it("starts as a draft with one variant, says what is missing, and is ready once it has a price and a stock number", async () => {
      const s = await store();
      expect(rules((await s.browser.post(`${s.base}/products`, { title: { en: "  " } }).expect(400)).body)).toEqual(["title:required"]);
      const made = await create(s, "  Test   product 1 ");
      expect(made).toMatchObject({ type: "physical", slug: "test-product-1", title: text("Test product 1"), state: "draft", missing: ["price", "stock"], archived: false, options: [], pictures: [], categoryIds: [] });
      expect(made.variants).toEqual([{ id: expect.any(String), values: [], sku: null, price: null, salePrice: null, cost: null, keeps: null, stock: null, low: false, pictureFileId: null }]);
      // The same title again gets an address of its own.
      expect((await create(s, "Test product 1")).slug).toBe("test-product-1-2");

      const priced = (await variant(s, made.id, made.variants[0].id, { price: 10000, cost: 6000, sku: " TEST-1 " })).data;
      expect(priced).toMatchObject({ state: "draft", missing: ["stock"] });
      expect(priced.variants[0]).toMatchObject({ price: 10000, cost: 6000, keeps: 4000, sku: "TEST-1", stock: null });
      const counted = (await variant(s, made.id, made.variants[0].id, { stock: 5 })).data;
      expect(counted).toMatchObject({ state: "ready", missing: [] });
    });

    it("keeps a discounted price under the price and works out what is kept from it", async () => {
      const s = await store();
      const made = await create(s);
      const id = made.variants[0].id;
      await variant(s, made.id, id, { price: 10000, cost: 6000 });
      expect(rules(await variant(s, made.id, id, { salePrice: 10000 }, 400))).toEqual(["salePrice:under_price"]);
      expect((await variant(s, made.id, id, { salePrice: 8000 })).data.variants[0]).toMatchObject({ price: 10000, salePrice: 8000, keeps: 2000 });
      // Each change of money is in the audit trail, with no title in it.
      const events = await t.prisma.auditEvent.findMany({ where: { action: "product.price_changed" }, orderBy: { occurredAt: "asc" } });
      expect(events).toHaveLength(2);
      expect(events[1]).toMatchObject({ targetType: "product", targetId: made.id, before: { price: 10000, salePrice: null, cost: 6000 }, after: { price: 10000, salePrice: 8000, cost: 6000, variantId: id } });
      // A price taken away takes its sale price with it.
      expect((await variant(s, made.id, id, { price: null })).data.variants[0]).toMatchObject({ price: null, salePrice: null, keeps: null });
      expect(rules(await variant(s, made.id, id, { price: -1 }, 400))).toEqual(["price:min"]);
    });

    it("records every change of stock as a movement, and says when it is low", async () => {
      const s = await store();
      await s.browser.put(s.base, { lowStock: 2 }).expect(200);
      const made = await create(s);
      const id = made.variants[0].id;
      await variant(s, made.id, id, { stock: 10 });
      expect((await variant(s, made.id, id, { stock: 2 })).data.variants[0]).toMatchObject({ stock: 2, low: true });
      // The same number again is no movement.
      await variant(s, made.id, id, { stock: 2 });
      const movements = await t.prisma.stockMovement.findMany({ where: { variantId: id }, orderBy: { balance: "desc" } });
      expect(movements.map((movement) => [movement.reason, movement.delta, movement.balance, movement.createdById])).toEqual([["set", 10, 10, s.owner.id], ["set", -8, 2, s.owner.id]]);
      expect(rules(await variant(s, made.id, id, { stock: -1 }, 400))).toEqual(["stock:min"]);
    });

    it("keeps a SKU to one variant in the store", async () => {
      const s = await store();
      const [one, two] = [await create(s, "Test product 1"), await create(s, "Test product 2")];
      await variant(s, one.id, one.variants[0].id, { sku: "TEST-1" });
      expect(rules(await variant(s, two.id, two.variants[0].id, { sku: "TEST-1" }, 400))).toEqual(["sku:taken"]);
      // Another store may use the same one, and clearing it frees it.
      const other = await store("owner-2@example.test", "test-store-2");
      const theirs = await create(other);
      await variant(other, theirs.id, theirs.variants[0].id, { sku: "TEST-1" });
      await variant(s, one.id, one.variants[0].id, { sku: null });
      await variant(s, two.id, two.variants[0].id, { sku: "TEST-1" });
    });

    it("changes its texts, address, pictures and categories; a picture must be the workspace's", async () => {
      const s = await store();
      const made = await create(s);
      const fileId = (await s.browser.upload(`/v1/workspaces/${s.workspaceId}/files`, { kind: "photo" }, { bytes: await png(), name: "one.png" }).expect(201)).body.data.id as string;
      const second = (await s.browser.upload(`/v1/workspaces/${s.workspaceId}/files`, { kind: "photo" }, { bytes: await png(), name: "two.png" }).expect(201)).body.data.id as string;
      const category = (await s.browser.post(`${s.base}/categories`, { name: text("Test category 1") }).expect(201)).body.data;
      const patch = (body: object, status = 200) => s.browser.patch(`${s.base}/products/${made.id}`, body).expect(status);

      const saved = (await patch({ title: { ar: "منتج اختبار" }, description: { en: "A test description." }, slug: "My-Test", featured: true, pictures: [{ fileId, alt: text("Front") }, { fileId: second }], categoryIds: [category.id] })).body.data;
      expect(saved).toMatchObject({ title: text("Test product 1", "منتج اختبار"), description: text("A test description."), slug: "my-test", featured: true, categoryIds: [category.id] });
      expect(saved.pictures).toEqual([{ fileId, alt: text("Front") }, { fileId: second, alt: text("") }]);
      // A variant's own picture is one of the product's, and goes when the product no longer shows it.
      expect((await variant(s, made.id, made.variants[0].id, { pictureFileId: second })).data.variants[0].pictureFileId).toBe(second);
      expect(rules(await variant(s, made.id, made.variants[0].id, { pictureFileId: category.id }, 400))).toEqual(["pictureFileId:not_a_picture"]);
      // A new order keeps each picture's words; one left out is taken off.
      const reordered = (await patch({ pictures: [{ fileId }] })).body.data;
      expect(reordered.pictures).toEqual([{ fileId, alt: text("Front") }]);
      expect(reordered.variants[0].pictureFileId).toBeNull();

      expect(rules((await patch({ slug: "not a slug" }, 400)).body)).toEqual(["slug:invalid"]);
      const other = await create(s, "Test product 2");
      expect(rules((await patch({ slug: other.slug }, 400)).body)).toEqual(["slug:taken"]);
      expect(rules((await patch({ pictures: [{ fileId }, { fileId }] }, 400)).body)).toEqual(["pictures:repeated"]);
      expect(rules((await patch({ pictures: [{ fileId: category.id }] }, 400)).body)).toEqual(["pictures.0:not_a_picture"]);
      expect(rules((await patch({ categoryIds: [made.id] }, 400)).body)).toEqual(["categoryIds:unknown"]);
      // A file deleted since is left out when the product is read.
      await s.browser.delete(`/v1/workspaces/${s.workspaceId}/files/${fileId}`).expect(204);
      expect((await product(s, made.id)).pictures).toEqual([]);
    });

    it("starts from a product of the brief: its name and description copied once, in the store's default language", async () => {
      const s = await store();
      const now = t.clock.now();
      const brief = await t.prisma.briefProduct.create({ data: { workspaceId: s.workspaceId, name: "Test brief product", description: "What the brief says of it.", difference: "", createdAt: now, updatedAt: now } });
      const made = (await s.browser.post(`${s.base}/products`, { title: {}, fromBriefProductId: brief.id }).expect(201)).body.data;
      expect(made).toMatchObject({ title: text("Test brief product"), description: text("What the brief says of it."), state: "draft" });
      // A copy: the brief's product changing later changes nothing here.
      await t.prisma.briefProduct.update({ where: { id: brief.id }, data: { name: "Renamed" } });
      expect((await product(s, made.id)).title).toEqual(text("Test brief product"));
      expect(rules((await s.browser.post(`${s.base}/products`, { title: {}, fromBriefProductId: s.storeId }).expect(400)).body)).toEqual(["fromBriefProductId:unknown"]);
    });
  });

  describe("options and variants", () => {
    it("gives the one variant the first value of each new option and keeps its stock; the other combinations exist only when made", async () => {
      const s = await store();
      const made = await create(s);
      const only = made.variants[0].id;
      await variant(s, made.id, only, { price: 10000, stock: 7, sku: "TEST-1" });

      const saved = (await options(s, made.id, sizeAndColour)).data;
      expect(saved.options.map((option: { name: object; values: Array<{ label: { en: string } }> }) => [option.name, option.values.map((value) => value.label.en)])).toEqual([[text("Size", "المقاس"), ["S", "M"]], [text("Colour"), ["Red", "Blue"]]]);
      const [size, colour] = saved.options;
      expect(saved.variants).toHaveLength(1);
      // The same variant, by its id, with its stock, price and SKU.
      expect(saved.variants[0]).toMatchObject({ id: only, stock: 7, price: 10000, sku: "TEST-1", values: [{ optionId: size.id, valueId: size.values[0].id }, { optionId: colour.id, valueId: colour.values[0].id }] });

      // One more combination, by hand: the first variant's price, and no stock number, so the product is a draft again.
      const added = (await s.browser.post(`${s.base}/products/${made.id}/variants`, { valueIds: [size.values[1].id, colour.values[1].id] }).expect(201)).body.data;
      expect(added.variants).toHaveLength(2);
      expect(added.variants[1]).toMatchObject({ price: 10000, stock: null, sku: null });
      expect(added).toMatchObject({ state: "draft", missing: ["stock"] });
      const add = (valueIds: string[]) => s.browser.post(`${s.base}/products/${made.id}/variants`, { valueIds }).expect(400);
      expect(rules((await add([size.values[1].id, colour.values[1].id])).body)).toEqual(["valueIds:exists"]);
      expect(rules((await add([size.values[0].id])).body)).toEqual(["valueIds:one_of_each_option"]);
      expect(rules((await add([size.values[0].id, size.values[1].id])).body)).toEqual(["valueIds:one_of_each_option"]);

      // Every combination at once.
      const all = (await options(s, made.id, { options: saved.options.map(asInput), allCombinations: true })).data;
      expect(all.variants).toHaveLength(4);
      expect(all.variants.map((one: { id: string }) => one.id).slice(0, 2)).toEqual([only, added.variants[1].id]);
    });

    it("changes no variant for a new name, a translation or a new order", async () => {
      const s = await store();
      const made = await create(s);
      await variant(s, made.id, made.variants[0].id, { price: 500, stock: 3 });
      const first = (await options(s, made.id, { ...sizeAndColour, allCombinations: true })).data;
      const [size, colour] = first.options;
      const before = new Map(first.variants.map((one: { id: string; values: unknown; stock: number | null }) => [one.id, one]));

      const renamed = (
        await options(s, made.id, {
          options: [
            { id: colour.id, name: { ar: "اللون" }, values: [{ id: colour.values[1].id, label: { en: "Navy" } }, { id: colour.values[0].id, label: { en: "Crimson" } }] },
            { id: size.id, name: { en: "Size" }, values: size.values.map(asValue) },
          ],
        })
      ).data;
      expect(renamed.options.map((option: { name: object }) => option.name)).toEqual([text("Colour", "اللون"), text("Size", "المقاس")]);
      expect(renamed.options[0].values.map((value: { label: { en: string } }) => value.label.en)).toEqual(["Navy", "Crimson"]);
      expect(renamed.variants).toHaveLength(4);
      for (const one of renamed.variants as Array<{ id: string; stock: number | null; values: Array<{ valueId: string }> }>) {
        const was = before.get(one.id) as { stock: number | null; values: Array<{ valueId: string }> };
        expect(one.stock).toBe(was.stock);
        expect(one.values.map((value) => value.valueId).sort()).toEqual(was.values.map((value) => value.valueId).sort());
      }
      expect(await t.prisma.stockMovement.count()).toBe(1);
    });

    it("removes a value's variants unless one has stock, and refuses to drop an option that would leave two variants the same", async () => {
      const s = await store();
      const made = await create(s);
      const first = (await options(s, made.id, { ...sizeAndColour, allCombinations: true })).data;
      const [size, colour] = first.options;
      const red = first.variants.find((one: { values: Array<{ valueId: string }> }) => one.values.some((value) => value.valueId === colour.values[0].id));
      await variant(s, made.id, red.id, { stock: 4 });

      const noRed = { options: [asInput(size), { ...asInput(colour), values: [asValue(colour.values[1])] }] };
      expect(rules(await options(s, made.id, noRed, 400))).toEqual(["options:in_stock"]);
      expect(rules(await options(s, made.id, { options: [asInput(size)] }, 400))).toEqual(["options:would_collide"]);
      // Nothing was changed by a refusal.
      expect((await product(s, made.id)).variants).toHaveLength(4);

      await variant(s, made.id, red.id, { stock: 0 });
      const after = (await options(s, made.id, noRed)).data;
      expect(after.variants).toHaveLength(2);
      expect(after.options[1].values).toHaveLength(1);
      // Colour has one value left: dropping it leaves each size its one variant.
      const sizesOnly = (await options(s, made.id, { options: [asInput(after.options[0])] })).data;
      expect(sizesOnly.options).toHaveLength(1);
      expect(sizesOnly.variants.map((one: { id: string }) => one.id)).toEqual(after.variants.map((one: { id: string }) => one.id));

      // A combination no longer kept: not the last, and not one with stock.
      const [a, b] = sizesOnly.variants;
      await variant(s, made.id, a.id, { stock: 1 });
      const del = (id: string, status: number) => s.browser.delete(`${s.base}/products/${made.id}/variants/${id}`).expect(status);
      expect(rules((await del(a.id, 400)).body)).toEqual(["variant:in_stock"]);
      expect((await del(b.id, 200)).body.data.variants).toHaveLength(1);
      await variant(s, made.id, a.id, { stock: 0 });
      expect(rules((await del(a.id, 400)).body)).toEqual(["variant:last"]);
    });

    it("keeps a product to 3 options and 100 combinations", async () => {
      const s = await store();
      const made = await create(s);
      const option = (count: number) => ({ name: text("Test option"), values: Array.from({ length: count }, (_, at) => ({ label: text(`Value ${String(at + 1)}`) })) });
      expect((await options(s, made.id, { options: [option(1), option(1), option(1), option(1)] }, 400)).errorCode).toBe("validation_failed");
      expect(rules(await options(s, made.id, { options: [option(11), option(10)], allCombinations: true }, 400))).toEqual(["options:too_many_variants"]);
      expect(rules(await options(s, made.id, { options: [{ name: text(""), values: [{ label: text("") }] }] }, 400))).toEqual(["options.0.name:required", "options.0.values.0.label:required"]);
      expect((await options(s, made.id, { options: [option(10), option(10)], allCombinations: true })).data.variants).toHaveLength(100);
    });
  });

  describe("a product's states", () => {
    async function ready(s: Store, title = "Test product 1") {
      const made = await create(s, title);
      await variant(s, made.id, made.variants[0].id, { price: 10000, stock: 5 });
      return made;
    }
    const act = (s: Store, id: string, action: string, status = 200) => s.browser.post(`${s.base}/products/${id}/${action}`, {}).expect(status);

    it("goes on the store only with nothing missing, and then keeps what it needs", async () => {
      const s = await store();
      const draft = await create(s);
      const refusedBody = (await act(s, draft.id, "publish", 409)).body;
      expect(refusedBody.errorCode).toBe("product_not_ready");
      expect(rules(refusedBody)).toEqual(["price:required", "stock:required"]);

      const made = await ready(s, "Test product 2");
      expect((await act(s, made.id, "publish")).body.data).toMatchObject({ state: "published", missing: [] });
      // Again changes nothing: one audit event.
      await act(s, made.id, "publish");
      expect(await t.prisma.auditEvent.count({ where: { action: "product.published", targetId: made.id } })).toBe(1);

      expect((await variant(s, made.id, made.variants[0].id, { price: null }, 409)).errorCode).toBe("product_published");
      expect((await s.browser.patch(`${s.base}/products/${made.id}`, { title: { en: "", ar: "" } }).expect(409)).body.errorCode).toBe("product_published");
      // A combination added while it is on the store has none to sell, never an unknown number.
      const withOptions = (await options(s, made.id, { options: [sizeAndColour.options[0]], allCombinations: true })).data;
      expect(withOptions.variants.map((one: { stock: number }) => one.stock)).toEqual([5, 0]);
      expect(withOptions.state).toBe("published");

      expect((await act(s, made.id, "unpublish")).body.data.state).toBe("ready");
      expect(await t.prisma.auditEvent.count({ where: { action: "product.unpublished", targetId: made.id } })).toBe(1);
    });

    it("asks for the title in every language of the store where the store says so", async () => {
      const s = await store();
      await s.browser.put(s.base, { textInAll: true }).expect(200);
      const made = await ready(s);
      expect(await product(s, made.id)).toMatchObject({ state: "draft", missing: ["title"] });
      expect(rules((await act(s, made.id, "publish", 409)).body)).toEqual(["title:required"]);
      await s.browser.patch(`${s.base}/products/${made.id}`, { title: { ar: "منتج اختبار" } }).expect(200);
      expect((await act(s, made.id, "publish")).body.data.state).toBe("published");
    });

    it("is archived with everything kept and changed only once restored; deleting removes it and its stock record", async () => {
      const s = await store();
      const made = await ready(s);
      await act(s, made.id, "publish");
      expect((await act(s, made.id, "archive")).body.data).toMatchObject({ archived: true, state: "ready" });
      expect((await s.browser.patch(`${s.base}/products/${made.id}`, { featured: true }).expect(409)).body.errorCode).toBe("product_archived");
      expect((await variant(s, made.id, made.variants[0].id, { stock: 1 }, 409)).errorCode).toBe("product_archived");
      expect((await act(s, made.id, "publish", 409)).body.errorCode).toBe("product_archived");
      expect((await act(s, made.id, "restore")).body.data).toMatchObject({ archived: false, state: "ready" });
      expect((await product(s, made.id)).variants[0]).toMatchObject({ price: 10000, stock: 5 });

      await s.browser.delete(`${s.base}/products/${made.id}`).expect(204);
      await s.browser.get(`${s.base}/products/${made.id}`).expect(404);
      expect(await t.prisma.productVariant.count()).toBe(0);
      expect(await t.prisma.stockMovement.count()).toBe(0);
      const actions = (await t.prisma.auditEvent.findMany({ where: { targetType: "product", targetId: made.id }, orderBy: { occurredAt: "asc" } })).map((event) => event.action);
      expect(actions).toEqual(["product.price_changed", "product.published", "product.archived", "product.restored", "product.deleted"]);
    });

    it("is copied as a draft on its own address, with prices and no SKU or stock number", async () => {
      const s = await store();
      const made = await ready(s);
      await variant(s, made.id, made.variants[0].id, { sku: "TEST-1", cost: 4000 });
      const first = (await options(s, made.id, { ...sizeAndColour, allCombinations: true })).data;
      await act(s, made.id, "publish", 409);
      const copy = (await act(s, made.id, "duplicate", 201)).body.data;
      expect(copy).toMatchObject({ slug: "test-product-1-2", title: text("Test product 1"), state: "draft", missing: ["stock"] });
      expect(copy.id).not.toBe(made.id);
      expect(copy.variants).toHaveLength(4);
      expect(copy.variants.every((one: { price: number; cost: number; sku: string | null; stock: number | null }) => one.price === 10000 && one.cost === 4000 && one.sku === null && one.stock === null)).toBe(true);
      // Its options and values are its own: none of the first product's ids.
      const firstIds = new Set(first.options.flatMap((option: { id: string; values: Array<{ id: string }> }) => [option.id, ...option.values.map((value) => value.id)]));
      expect(copy.options.flatMap((option: { id: string; values: Array<{ id: string }> }) => [option.id, ...option.values.map((value) => value.id)]).some((id: string) => firstIds.has(id))).toBe(false);
    });
  });

  describe("the list and the categories", () => {
    it("lists the store's products newest first, narrowed by state, category, low stock and words", async () => {
      const s = await store();
      await s.browser.put(s.base, { lowStock: 2 }).expect(200);
      const category = (await s.browser.post(`${s.base}/categories`, { name: text("Test category 1") }).expect(201)).body.data;
      const draft = await create(s, "Alpha test product");
      t.clock.advance(1000);
      const readyOne = await create(s, "Beta test product");
      await variant(s, readyOne.id, readyOne.variants[0].id, { price: 2000, stock: 1, sku: "BETA-9" });
      await s.browser.patch(`${s.base}/products/${readyOne.id}`, { categoryIds: [category.id], title: { ar: "منتج بيتا" } }).expect(200);
      t.clock.advance(1000);
      const live = await create(s, "Gamma test product");
      await variant(s, live.id, live.variants[0].id, { price: 9000, salePrice: 7000, stock: 50 });
      await s.browser.post(`${s.base}/products/${live.id}/publish`, {}).expect(200);
      t.clock.advance(1000);
      const gone = await create(s, "Delta test product");
      await s.browser.post(`${s.base}/products/${gone.id}/archive`, {}).expect(200);

      const list = async (query = "") => (await s.browser.get(`${s.base}/products${query}`).expect(200)).body.data.items.map((item: { id: string }) => item.id);
      expect(await list()).toEqual([live.id, readyOne.id, draft.id]);
      expect(await list("?filter=published")).toEqual([live.id]);
      expect(await list("?filter=ready")).toEqual([readyOne.id]);
      expect(await list("?filter=draft")).toEqual([draft.id]);
      expect(await list("?filter=archived")).toEqual([gone.id]);
      expect(await list(`?categoryId=${category.id}`)).toEqual([readyOne.id]);
      expect(await list("?low=true")).toEqual([readyOne.id]);
      expect(await list("?q=GAMMA")).toEqual([live.id]);
      expect(await list("?q=beta-9")).toEqual([readyOne.id]);
      expect(await list(`?q=${encodeURIComponent("بيتا")}`)).toEqual([readyOne.id]);
      expect((await s.browser.get(`${s.base}/products?filter=nope`).expect(400)).body.errorCode).toBe("validation_failed");

      const items = (await s.browser.get(`${s.base}/products`).expect(200)).body.data.items;
      expect(items[0]).toMatchObject({ state: "published", priceFrom: 7000, priceTo: 7000, stock: 50, low: false, variants: 1, coverFileId: null });
      expect(items[1]).toMatchObject({ state: "ready", stock: 1, low: true });
      expect(items[2]).toMatchObject({ state: "draft", missing: ["price", "stock"], priceFrom: null, stock: null });
      expect((await s.browser.get(`${s.base}/categories`).expect(200)).body.data).toEqual([{ id: category.id, slug: "test-category-1", name: text("Test category 1"), products: 1 }]);
    });

    it("gives the list in pages", async () => {
      const s = await store();
      const now = t.clock.now().getTime();
      await t.prisma.product.createMany({ data: Array.from({ length: 31 }, (_, at) => ({ storeId: s.storeId, slug: `test-${String(at)}`, title: text(`Test ${String(at)}`), description: text(""), createdAt: new Date(now + at * 1000), updatedAt: new Date(now) })) });
      const first = (await s.browser.get(`${s.base}/products`).expect(200)).body.data;
      expect(first.items).toHaveLength(30);
      const second = (await s.browser.get(`${s.base}/products?cursor=${first.nextCursor as string}`).expect(200)).body.data;
      expect(second.items.map((item: { title: { en: string } }) => item.title.en)).toEqual(["Test 0"]);
      expect(second.nextCursor).toBeNull();
    });

    it("keeps categories in the merchant's order; deleting one takes no product with it", async () => {
      const s = await store();
      const add = async (name: string) => (await s.browser.post(`${s.base}/categories`, { name: text(name) }).expect(201)).body.data;
      const [one, two, three] = [await add("Test one"), await add("Test two"), await add("اختبار")];
      expect(three.slug).toBe("category");
      expect(rules((await s.browser.post(`${s.base}/categories`, { name: text("") }).expect(400)).body)).toEqual(["name:required"]);
      expect(rules((await s.browser.post(`${s.base}/categories`, { name: text("Again"), slug: "test-one" }).expect(400)).body)).toEqual(["slug:taken"]);

      const ordered = (await s.browser.put(`${s.base}/categories/order`, { ids: [three.id, one.id, two.id] }).expect(200)).body.data;
      expect(ordered.map((category: { id: string }) => category.id)).toEqual([three.id, one.id, two.id]);
      expect(rules((await s.browser.put(`${s.base}/categories/order`, { ids: [one.id, two.id] }).expect(400)).body)).toEqual(["ids:every_category_once"]);
      expect((await s.browser.patch(`${s.base}/categories/${one.id}`, { name: { ar: "واحد" }, slug: "first" }).expect(200)).body.data).toMatchObject({ slug: "first", name: text("Test one", "واحد") });

      const made = await create(s);
      await s.browser.patch(`${s.base}/products/${made.id}`, { categoryIds: [one.id, two.id] }).expect(200);
      await s.browser.delete(`${s.base}/categories/${one.id}`).expect(204);
      expect((await product(s, made.id)).categoryIds).toEqual([two.id]);
      await s.browser.delete(`${s.base}/categories/${one.id}`).expect(404);
    });
  });

  it("never reads or changes another store's catalog", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    const theirs = await create(other, "Their test product");
    const category = (await other.browser.post(`${other.base}/categories`, { name: text("Their category") }).expect(201)).body.data;
    const mine = await create(s);

    // Another account's workspace is not there for me at all.
    await s.browser.get(`${other.base}/products`).expect(404);
    await s.browser.get(`${other.base}/products/${theirs.id}`).expect(404);
    // And their ids, asked for under my own workspace, are no product of mine.
    const at = `${s.base}/products/${theirs.id}`;
    await s.browser.get(at).expect(404);
    await s.browser.patch(at, { featured: true }).expect(404);
    await s.browser.put(`${at}/options`, sizeAndColour).expect(404);
    await s.browser.patch(`${at}/variants/${theirs.variants[0].id}`, { price: 1 }).expect(404);
    await s.browser.patch(`${s.base}/products/${mine.id}/variants/${theirs.variants[0].id}`, { price: 1 }).expect(404);
    await s.browser.delete(`${at}/variants/${theirs.variants[0].id}`).expect(404);
    for (const action of ["publish", "unpublish", "archive", "restore", "duplicate"]) await s.browser.post(`${at}/${action}`, {}).expect(404);
    await s.browser.delete(at).expect(404);
    await s.browser.patch(`${s.base}/categories/${category.id}`, { name: text("Mine now") }).expect(404);
    await s.browser.delete(`${s.base}/categories/${category.id}`).expect(404);
    expect(rules((await s.browser.patch(`${s.base}/products/${mine.id}`, { categoryIds: [category.id] }).expect(400)).body)).toEqual(["categoryIds:unknown"]);

    expect((await s.browser.get(`${s.base}/products`).expect(200)).body.data.items.map((item: { id: string }) => item.id)).toEqual([mine.id]);
    expect(await product(other, theirs.id)).toMatchObject({ title: text("Their test product"), featured: false });
    expect((await other.browser.get(`${other.base}/categories`).expect(200)).body.data).toHaveLength(1);
  });

  it("refuses every change in a locked workspace and still reads", async () => {
    const s = await store();
    const made = await create(s);
    await t.prisma.workspace.update({ where: { id: s.workspaceId }, data: { lockedAt: t.clock.now() } });
    expect((await s.browser.get(`${s.base}/products/${made.id}`).expect(200)).body.data.id).toBe(made.id);
    expect((await s.browser.post(`${s.base}/products`, { title: { en: "Test" } }).expect(403)).body.errorCode).toBe("workspace_locked");
    expect((await s.browser.patch(`${s.base}/products/${made.id}/variants/${made.variants[0].id}`, { stock: 1 }).expect(403)).body.errorCode).toBe("workspace_locked");
  });
});

/** An option, or a value, as it is sent back unchanged: its id and its texts. */
function asValue(value: { id: string; label: { en: string; ar: string } }) {
  return { id: value.id, label: value.label };
}
function asInput(option: { id: string; name: { en: string; ar: string }; values: Array<{ id: string; label: { en: string; ar: string } }> }) {
  return { id: option.id, name: option.name, values: option.values.map(asValue) };
}

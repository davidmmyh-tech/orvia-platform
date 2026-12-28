import sharp from "sharp";
import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { ProductDrafts } from "@/modules/core/commerce/commerce.module";
import { DRAFT_PRODUCT_QUEUE, DRAFT_STUCK_MINUTES } from "@/modules/core/commerce/domain/product-draft-rules";
import { accountsFixtures } from "./accounts-fixtures";
import { heldAnswer, prepareWorkspace, until } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** The simulated text model costs a micro-dollar a token. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const FACTS = { slug: "test-store-1", languages: ["en", "ar"], defaultLanguage: "en" };
const text = (en: string, ar = "") => ({ en, ar });
const png = () => sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
/**
 * The simulated model repeats what it is asked, and the person's words come first in that: words
 * that hold the answer in JSON come back as the model's answer. Whatever stands beside the JSON
 * is still the person's own words, where a price or a stock number may come from.
 */
const saying = (answer: object, more = "") => `${JSON.stringify(answer)} ${more}`.trim();
const rules = (body: { details?: Array<{ field: string; rule: string }> }) => (body.details ?? []).map((detail) => `${detail.field}:${detail.rule}`);

/** docs/features/commerce/store-manager.md */
describe("The Store manager: product drafts (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief", "ai_chat", "agents"]) await t.setFlag(flag, true);
    model().requests.length = 0;
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    await queue().drain();
  });
  afterAll(() => t.app.close());

  const drafts = () => t.app.get(ProductDrafts, { strict: false });
  const model = () => t.app.get<SimulatedTextModel>(TEXT_MODEL);
  const queue = () => t.app.get<Queue>(getQueueToken(DRAFT_PRODUCT_QUEUE), { strict: false });
  const queued = async () => (await queue().getJobs(["waiting", "delayed", "prioritized"])).map((job) => job.data.draftId as string).sort();
  /** The worker's part. */
  const run = async (draftId: string) => {
    t.clock.advance(1_000);
    await drafts().run(draftId);
  };

  /** A workspace with a complete brief, `credits` to spend and a store with an address and a currency. */
  async function store(credits = 5_000, email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug }).expect(200);
    const base = `/v1/workspaces/${workspaceId}/catalog`;
    return { ...a, workspaceId, base, at: `${base}/drafts` };
  }
  type Store = Awaited<ReturnType<typeof store>>;
  const picture = async (s: Store, name: string) => (await s.browser.upload(`/v1/workspaces/${s.workspaceId}/files`, { kind: "photo" }, { bytes: await png(), name, type: "image/png" }).expect(201)).body.data.id as string;
  const ask = async (s: Store, items: object[], status = 201) => (await s.browser.post(s.at, { items }).expect(status)).body;
  const one = async (s: Store, id: string) => (await s.browser.get(`${s.at}/${id}`).expect(200)).body.data;
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  it("drafts a new product from the person's words and a photo, with their exact numbers, and changes nothing until approved", async () => {
    const s = await store();
    const category = (await s.browser.post(`${s.base}/categories`, { name: text("Bags", "حقائب") }).expect(201)).body.data;
    const material = (await s.browser.post(`${s.base}/specs`, { name: text("Material"), type: "text" }).expect(201)).body.data;
    const photo = await picture(s, "tote.png");
    const words = saying(
      {
        title: text("Leather tote", "حقيبة جلد"),
        description: text("A tote stitched by hand.", "حقيبة مخيطة يدويًا."),
        slug: "leather-tote",
        category: { existing: category.id },
        specs: [{ spec: material.id, text: { en: "Leather" } }, { new: { en: "Strap length" }, type: "number", number: 60 }],
        options: [{ name: text("Size", "المقاس"), values: [text("Small"), text("Large")] }],
        price: "250",
        stock: 20,
        pictures: [{ picture: 1, alt: text("The tote on a table") }],
        published: true,
      },
      "Two sizes, 250 EGP, 20 in stock, strap 60 cm",
    );
    const asked = (await ask(s, [{ words, fileIds: [photo] }])).data.items;
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ productId: null, status: "queued", decision: null, proposal: null, missing: [], credits: 0, error: null });
    expect(await queued()).toEqual([asked[0].id]);

    await run(asked[0].id);
    const draft = await one(s, asked[0].id);
    expect(draft).toMatchObject({ status: "done", decision: "open", error: null, productId: null, missing: [] });
    expect(draft.proposal).toEqual({
      title: text("Leather tote", "حقيبة جلد"),
      description: text("A tote stitched by hand.", "حقيبة مخيطة يدويًا."),
      slug: "leather-tote",
      category: { id: category.id, name: null },
      specs: [
        { specId: material.id, key: null, name: null, type: null, text: text("Leather"), number: null, choiceId: null },
        { specId: null, key: "new-1", name: text("Strap length"), type: "number", text: null, number: 60, choiceId: null },
      ],
      options: [{ name: text("Size", "المقاس"), values: [text("Small"), text("Large")] }],
      price: 25_000,
      stock: 20,
      pictures: [{ fileId: photo, alt: text("The tote on a table") }],
    });
    expect(draft.credits).toBeGreaterThan(0);
    expect(await balance(s.accountId)).toBe(5_000 - draft.credits);
    // The call is on record under the role, and the model was shown the photo.
    expect(await t.prisma.aiCall.findFirstOrThrow({ where: { action: "store.product" } })).toMatchObject({ accountId: s.accountId, role: "store" });
    expect(model().requests.at(-1)!.images).toHaveLength(1);
    // Nothing in the catalog yet.
    expect((await s.browser.get(`${s.base}/products`).expect(200)).body.data.items).toEqual([]);
    expect((await s.browser.get(`${s.base}/specs`).expect(200)).body.data).toHaveLength(1);

    const product = (await s.browser.post(`${s.at}/${asked[0].id as string}/approve`, {}).expect(200)).body.data;
    expect(product).toMatchObject({ title: text("Leather tote", "حقيبة جلد"), description: text("A tote stitched by hand.", "حقيبة مخيطة يدويًا."), slug: "leather-tote", state: "ready", missing: [], categoryIds: [category.id], pictures: [{ fileId: photo, alt: text("The tote on a table") }] });
    expect(product.options).toMatchObject([{ name: text("Size", "المقاس"), values: [{ label: text("Small") }, { label: text("Large") }] }]);
    // Both sizes at the price and the stock the person wrote.
    expect(product.variants.map((variant: { price: number; stock: number }) => [variant.price, variant.stock])).toEqual([[25_000, 20], [25_000, 20]]);
    const specs = (await s.browser.get(`${s.base}/specs`).expect(200)).body.data;
    expect(specs.map((spec: { name: { en: string }; type: string }) => [spec.name.en, spec.type])).toEqual([["Material", "text"], ["Strap length", "number"]]);
    expect(product.specs).toEqual([
      { specId: material.id, text: text("Leather"), number: null, choiceId: null },
      { specId: specs[1].id, text: null, number: 60, choiceId: null },
    ]);
    // Approved, never published; and decided once.
    expect(product.state).not.toBe("published");
    expect((await s.browser.get(s.at).expect(200)).body.data.items).toEqual([]);
    await s.browser.post(`${s.at}/${asked[0].id as string}/approve`, {}).expect(404);
    expect((await t.prisma.productDraft.findUniqueOrThrow({ where: { id: asked[0].id } }))).toMatchObject({ decision: "applied", proposal: null, productId: product.id });
  });

  it("leaves the price and the stock empty when the person gave none, reads Arabic numbers, and lists what is missing", async () => {
    const s = await store();
    const none = (await ask(s, [{ words: saying({ title: text("Plain tote"), description: text("A bag.") }) }])).data.items[0];
    // The person's words hold numbers, but the answer names no price: none is taken. (A number the answer names that nobody wrote is the rules' own test: here the model only repeats what it is told.)
    const arabic = (await ask(s, [{ words: saying({ title: { en: "Arabic tote" } }, "السعر ٢٥٠ جنيه والمخزون ٢٠") }])).data.items[0];
    await run(none.id);
    await run(arabic.id);
    expect(await one(s, none.id)).toMatchObject({ status: "done", decision: "open", proposal: { price: null, stock: null }, missing: ["price", "stock", "picture", "description"] });
    expect((await one(s, arabic.id)).proposal).toMatchObject({ price: null, stock: null });

    const product = (await s.browser.post(`${s.at}/${none.id as string}/approve`, {}).expect(200)).body.data;
    expect(product).toMatchObject({ title: text("Plain tote"), state: "draft", missing: ["price", "stock"] });
    expect(product.variants).toMatchObject([{ price: null, stock: null }]);

    // Asked again for that part alone: the numbers the person wrote are taken exactly, and the rest of the draft stays.
    const again = (await s.browser.post(`${s.at}/${arabic.id as string}/redo`, { group: "variants", note: saying({ price: "٢٥٠", stock: "٢٠", title: { en: "Not this part" } }) }).expect(200)).body.data;
    expect(again).toMatchObject({ status: "queued", group: "variants", decision: "open" });
    // While it runs it cannot be approved.
    await s.browser.post(`${s.at}/${arabic.id as string}/approve`, {}).expect(404);
    await run(arabic.id);
    const after = await one(s, arabic.id);
    expect(after).toMatchObject({ status: "done", group: "variants", proposal: { title: text("Arabic tote"), price: 25_000, stock: 20 } });
    expect(after.credits).toBeGreaterThan(again.credits);
    expect(after.missing).toEqual(["picture", "description"]);
  });

  it("prepares an existing product: texts and details over what it says, and the price the person wrote in place of the one it had", async () => {
    const s = await store();
    const product = (await s.browser.post(`${s.base}/products`, { title: text("Old name") }).expect(201)).body.data;
    await s.browser.patch(`${s.base}/products/${product.id as string}/variants/${product.variants[0].id as string}`, { price: 10_000 }).expect(200);
    const asked = (await ask(s, [{ productId: product.id, words: saying({ title: text("New name", "اسم جديد"), description: text("Now described."), slug: "ignored-for-an-existing-one", category: { new: text("Wallets") }, price: 250, stock: 7 }, "250 and 7") }])).data.items[0];
    expect(asked).toMatchObject({ productId: product.id, status: "queued" });
    // One draft at a time for a product.
    expect((await ask(s, [{ productId: product.id, words: "again" }], 409)).errorCode).toBe("product_draft_open");
    await run(asked.id);
    const draft = await one(s, asked.id);
    expect(draft.proposal).toMatchObject({ price: 25_000, stock: 7, category: { id: null, name: text("Wallets") } });
    // The product has its price already, so only the description in Arabic is still missing after approving.
    expect(draft.missing).toEqual(["picture", "description"]);
    // What it is now beside what approving makes of it.
    expect(draft.product).toEqual({ title: text("Old name"), price: { from: 10_000, effect: "set" }, stock: { from: null, effect: "set" }, saleEnds: false });
    expect((await ask(s, [{ productId: product.id, words: "again" }], 409)).errorCode).toBe("product_draft_open");

    // Approved without the new category.
    const after = (await s.browser.post(`${s.at}/${asked.id as string}/approve`, { withoutNewCategory: true }).expect(200)).body.data;
    expect(after).toMatchObject({ id: product.id, slug: product.slug, title: text("New name", "اسم جديد"), description: text("Now described."), categoryIds: [] });
    expect(after.variants).toMatchObject([{ price: 25_000, stock: 7 }]);
    expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "product.price_changed" }, orderBy: { occurredAt: "desc" } })).toMatchObject({ actorId: s.owner.id, targetId: product.id, before: { price: 10_000 }, after: { price: 25_000 } });
    // Decided: it answers for no product any more.
    expect((await one(s, asked.id)).product).toBeNull();
    expect((await s.browser.get(`${s.base}/categories`).expect(200)).body.data).toEqual([]);
    // Decided: the product can be prepared again.
    expect((await ask(s, [{ productId: product.id, words: "once more" }])).data.items[0].status).toBe("queued");
  });

  /** A product with these numbers, and what approving a draft that says only this makes of it. */
  async function numbered(s: Store, name: string, now: { price: number; salePrice?: number; stock: number }, sizes: string[] = []) {
    const product = (await s.browser.post(`${s.base}/products`, { title: text(name) }).expect(201)).body.data;
    await s.browser.patch(`${s.base}/products/${product.id as string}/variants/${product.variants[0].id as string}`, now).expect(200);
    if (sizes.length === 0) return product.id as string;
    await s.browser.put(`${s.base}/products/${product.id as string}/options`, { options: [{ name: text("Size"), values: sizes.map((size) => ({ label: text(size) })) }], allCombinations: true }).expect(200);
    return product.id as string;
  }
  async function draftOf(s: Store, productId: string, answer: object, more: string) {
    const asked = (await ask(s, [{ productId, words: saying(answer, more) }])).data.items[0];
    await run(asked.id);
    return one(s, asked.id);
  }
  const variantsOf = async (s: Store, productId: string) => (await s.browser.get(`${s.base}/products/${productId}`).expect(200)).body.data.variants as Array<{ id: string; price: number | null; salePrice: number | null; stock: number | null }>;
  const approve = (s: Store, draftId: string) => s.browser.post(`${s.at}/${draftId}/approve`, {}).expect(200);

  it("changes a price alone, says so beside the old one, ends a sale that is not under it, and leaves the rest of the product", async () => {
    const s = await store();
    const id = await numbered(s, "Classic tote", { price: 25_000, salePrice: 20_000, stock: 9 });
    const draft = await draftOf(s, id, { price: 180 }, "Make it 180");
    expect(draft).toMatchObject({ status: "done", decision: "open", proposal: { title: text(""), price: 18_000, stock: null }, product: { title: text("Classic tote"), price: { from: 25_000, effect: "set" }, stock: { from: 9, effect: null }, saleEnds: true } });
    await approve(s, draft.id);
    expect(await variantsOf(s, id)).toMatchObject([{ price: 18_000, salePrice: null, stock: 9 }]);
    expect((await s.browser.get(`${s.base}/products/${id}`).expect(200)).body.data.title).toEqual(text("Classic tote"));
  });

  it("gives every size the new price they share, and leaves a count of its own where it is", async () => {
    const s = await store();
    const id = await numbered(s, "Shirt", { price: 25_000, stock: 9 }, ["S", "M"]);
    const [small, medium] = await variantsOf(s, id);
    expect([small!.stock, medium!.stock]).toEqual([9, null]);
    const draft = await draftOf(s, id, { price: 300, stock: 12 }, "300 now, 12 in stock");
    expect(draft.product).toMatchObject({ price: { from: 25_000, effect: "set" }, stock: { from: null, effect: "fills" } });
    await approve(s, draft.id);
    expect(await variantsOf(s, id)).toMatchObject([{ id: small!.id, price: 30_000, stock: 9 }, { id: medium!.id, price: 30_000, stock: 12 }]);

    // Sizes with prices of their own keep them, and the draft says so before anyone approves.
    await s.browser.patch(`${s.base}/products/${id}/variants/${medium!.id}`, { price: 40_000 }).expect(200);
    const kept = await draftOf(s, id, { price: 350 }, "350");
    expect(kept.product).toMatchObject({ price: { from: null, effect: "kept" }, stock: { effect: null } });
    await approve(s, kept.id);
    expect((await variantsOf(s, id)).map((variant) => variant.price)).toEqual([30_000, 40_000]);
  });

  it("has nothing to show for a product the store has when the answer changes nothing of it", async () => {
    const s = await store();
    const id = await numbered(s, "Classic tote", { price: 25_000, stock: 9 });
    const photo = await picture(s, "tote.png");
    await s.browser.patch(`${s.base}/products/${id}`, { pictures: [{ fileId: photo }] }).expect(200);
    // Its own picture comes back with any answer: that alone is no change.
    expect(await draftOf(s, id, { nothing: true }, "")).toMatchObject({ status: "failed", error: "nothing_usable", decision: null, proposal: null, product: null });
    // The same price again is a draft with nothing to do, and says so.
    expect(await draftOf(s, id, { price: 250 }, "250")).toMatchObject({ status: "done", product: { price: { from: 25_000, effect: null } } });
  });

  it("waits for a person where a price or a stock number takes another's place, also when the Store manager approves by itself", async () => {
    const s = await store();
    await s.browser.put(`/v1/workspaces/${s.workspaceId}/team/roles/store/auto-approve`, { on: true }).expect(200);
    const id = await numbered(s, "Classic tote", { price: 25_000, stock: 9 });
    const cheaper = await draftOf(s, id, { price: 25 }, "25");
    expect(cheaper).toMatchObject({ status: "done", decision: "open" });
    expect(await variantsOf(s, id)).toMatchObject([{ price: 25_000 }]);
    await s.browser.post(`${s.at}/${cheaper.id as string}/discard`).expect(204);
    // Words alone, or a first price, are still approved by it.
    expect(await draftOf(s, id, { title: text("Classic tote, large") }, "")).toMatchObject({ decision: "applied" });
    const plain = (await s.browser.post(`${s.base}/products`, { title: text("Belt") }).expect(201)).body.data.id as string;
    expect(await draftOf(s, plain, { price: 90 }, "90")).toMatchObject({ decision: "applied" });
    expect(await variantsOf(s, plain)).toMatchObject([{ price: 9_000 }]);
  });

  describe("a draft asked for differently (what the Team chat's \"changes\" does)", () => {
    const again = (s: Store, draftId: string, item: { words: string; productId?: string }) => drafts().ask(s.workspaceId, s.owner.id, { items: [item] }, [draftId]);

    it("is made again in its own place, from what it said, and cannot be approved meanwhile", async () => {
      const s = await store();
      const asked = (await ask(s, [{ words: saying({ title: text("Leather tote"), description: text("A long story."), price: 250 }, "250") }])).data.items[0];
      await run(asked.id);
      const [next] = await again(s, asked.id, { words: saying({ title: text("Leather tote"), description: text("Short."), price: 300 }, "300") });
      expect(next).toMatchObject({ id: asked.id, status: "queued", decision: "open" });
      await s.browser.post(`${s.at}/${asked.id as string}/approve`, {}).expect(404);
      await run(asked.id);
      const made = await one(s, asked.id);
      expect(made).toMatchObject({ status: "done", decision: "open", proposal: { description: text("Short."), price: 30_000 } });
      expect(made.credits).toBeGreaterThan(next!.credits);
      // The role is shown the draft it replaces, so what nobody spoke of stays.
      expect(model().requests.at(-1)!.turns.at(-1)!.content).toMatch(/\[The draft this takes the place of\]\nKeep of it what the person's words do not change\.\n.*Leather tote.*A long story\./);
      expect(await t.prisma.productDraft.count()).toBe(1);
    });

    it("stays as it was when the new run fails", async () => {
      const s = await store();
      const asked = (await ask(s, [{ words: saying({ title: text("Leather tote") }) }])).data.items[0];
      await run(asked.id);
      await again(s, asked.id, { words: "Something with no answer in it" });
      await run(asked.id);
      expect(await one(s, asked.id)).toMatchObject({ status: "failed", error: "nothing_usable", decision: "open", proposal: { title: text("Leather tote") } });
      await approve(s, asked.id);
    });

    it("drops what a run already going comes back with, and counts what it took", async () => {
      const s = await store();
      const asked = (await ask(s, [{ words: "Leather tote" }])).data.items[0];
      const held = heldAnswer(t, JSON.stringify({ title: text("Too late") }), "");
      const late = run(asked.id);
      await until(held.asked);
      t.clock.advance(1_000);
      await again(s, asked.id, { words: saying({ title: text("Leather tote, large") }) });
      held.go();
      await late;
      const waiting = await one(s, asked.id);
      expect(waiting).toMatchObject({ status: "queued", decision: null, proposal: null });
      expect(waiting.credits).toBeGreaterThan(0);
      await run(asked.id);
      const made = await one(s, asked.id);
      expect(made).toMatchObject({ status: "done", decision: "open", proposal: { title: text("Leather tote, large") } });
      expect(await balance(s.accountId)).toBe(5_000 - made.credits);
    });

    it("is refused once somebody decided on it, and for another workspace's draft", async () => {
      const s = await store();
      const other = await store(5_000, "owner-2@example.test", "test-store-2");
      const asked = (await ask(s, [{ words: saying({ title: text("Leather tote") }) }])).data.items[0];
      await run(asked.id);
      await expect(again(other, asked.id, { words: "Mine now" })).rejects.toMatchObject({ errorCode: "not_found" });
      await s.browser.post(`${s.at}/${asked.id as string}/discard`).expect(204);
      await expect(again(s, asked.id, { words: "Again" })).rejects.toMatchObject({ errorCode: "not_found" });
      expect(await t.prisma.productDraft.count()).toBe(1);
    });
  });

  it("takes up to five products in one request, each its own run, and refuses what cannot be drafted", async () => {
    const s = await store();
    const other = await store(5_000, "owner-2@example.test", "test-store-2");
    const foreign = await picture(other, "theirs.png");
    const theirs = (await other.browser.post(`${other.base}/products`, { title: text("Theirs") }).expect(201)).body.data;
    const five = Array.from({ length: 5 }, (_, at) => ({ words: saying({ title: text(`Test product ${String(at + 1)}`) }) }));
    expect(rules(await ask(s, [...five, { words: "a sixth" }], 400))).toEqual(["items:arrayMaxSize"]);
    expect(rules(await ask(s, [], 400))).toEqual(["items:arrayMinSize"]);
    expect(rules(await ask(s, [{ words: "  " }, { words: "ok", fileIds: [foreign] }, { words: "ok", productId: theirs.id }], 400))).toEqual(["items.0.words:required", "items.1.fileIds:not_a_picture", "items.2.productId:unknown"]);
    expect(await queued()).toEqual([]);

    const asked = (await ask(s, five)).data.items as Array<{ id: string }>;
    expect(asked).toHaveLength(5);
    expect(await queued()).toEqual(asked.map((draft) => draft.id).sort());
    for (const draft of asked) await run(draft.id);
    const listed = (await s.browser.get(s.at).expect(200)).body.data.items as Array<{ status: string; proposal: { title: { en: string } } }>;
    expect(listed.map((draft) => draft.status)).toEqual(Array(5).fill("done"));
    expect(listed.map((draft) => draft.proposal.title.en).sort()).toEqual(five.map((_, at) => `Test product ${String(at + 1)}`));
    expect(await t.prisma.aiCall.count({ where: { action: "store.product", accountId: s.accountId } })).toBe(5);

    // Another workspace sees none of them and decides none of them.
    expect((await other.browser.get(other.at).expect(200)).body.data.items).toEqual([]);
    await other.browser.get(`${other.at}/${asked[0]!.id}`).expect(404);
    await other.browser.post(`${other.at}/${asked[0]!.id}/approve`, {}).expect(404);
    await other.browser.post(`${other.at}/${asked[0]!.id}/discard`).expect(404);

    // Discarded: gone from the list, nothing made.
    await s.browser.post(`${s.at}/${asked[0]!.id}/discard`).expect(204);
    expect((await s.browser.get(s.at).expect(200)).body.data.items).toHaveLength(4);
    await s.browser.post(`${s.at}/${asked[0]!.id}/approve`, {}).expect(404);
    expect((await s.browser.get(`${s.base}/products`).expect(200)).body.data.items).toEqual([]);
  });

  it("refuses to start while the brief is not complete, and queues nothing", async () => {
    const a = await fx.account("owner-9@example.test", ["Test Business 9"]);
    const workspaceId = a.workspaces[0]!.id;
    await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug: "test-store-9" }).expect(200);
    const at = `/v1/workspaces/${workspaceId}/catalog/drafts`;
    expect((await a.browser.post(at, { items: [{ words: "A test bag" }] }).expect(409)).body.errorCode).toBe("brief_incomplete");
    expect((await a.browser.get(at).expect(200)).body.data.items).toEqual([]);
  });

  it("ends a run as failed with its reason: no credits, an answer with nothing usable, a worker that died", async () => {
    const s = await store(0);
    const broke = (await ask(s, [{ words: saying({ title: text("Tote") }) }])).data.items[0];
    await run(broke.id);
    expect(await one(s, broke.id)).toMatchObject({ status: "failed", error: "credits_exhausted", decision: null, proposal: null, credits: 0 });
    // A failed one is put away by discarding it.
    await s.browser.post(`${s.at}/${broke.id as string}/discard`).expect(204);

    const rich = await store(5_000, "owner-2@example.test", "test-store-2");
    const empty = (await ask(rich, [{ words: "A leather tote, nothing more" }])).data.items[0];
    await run(empty.id);
    const failed = await one(rich, empty.id);
    expect(failed).toMatchObject({ status: "failed", error: "nothing_usable", decision: null });
    // What the model took is still charged.
    expect(failed.credits).toBeGreaterThan(0);

    const lost = (await ask(rich, [{ words: saying({ title: text("Tote") }) }])).data.items[0];
    // Running: it can be neither approved nor discarded.
    await rich.browser.post(`${rich.at}/${lost.id as string}/discard`).expect(404);
    t.clock.advance((DRAFT_STUCK_MINUTES + 1) * 60_000);
    expect(await one(rich, lost.id)).toMatchObject({ status: "failed", error: "failed" });
  });

  it("is closed with the sites flag, open to members, and staff see its numbers", async () => {
    const s = await store();
    const asked = (await ask(s, [{ words: saying({ title: text("Tote") }) }])).data.items[0];
    await run(asked.id);
    expect((await admin.get("/v1/admin/catalog/drafts/numbers").expect(200)).body.data).toEqual({ made: 1, failed: 0, running: 0, waiting: 1 });
    await s.browser.get("/v1/admin/catalog/drafts/numbers").expect(401);

    await t.setFlag("sites", false);
    expect((await s.browser.get(s.at).expect(403)).body.errorCode).toBe("sites_closed");
    expect((await ask(s, [{ words: "x" }], 403)).errorCode).toBe("sites_closed");
    expect((await s.browser.post(`${s.at}/${asked.id as string}/approve`, {}).expect(403)).body.errorCode).toBe("sites_closed");
  });
});

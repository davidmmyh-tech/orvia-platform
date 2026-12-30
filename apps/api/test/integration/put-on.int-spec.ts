import { formatMoney } from "@orvistra/templates";
import sharp from "sharp";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { SIMULATED_MEDIA_COST, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { looksLike, MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { PICTURE_WORDS_RULE, WorkspaceReaders } from "@/modules/core/ai/ai.module";
import { Files } from "@/modules/core/files/files.module";
import { PutOn, TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { commerceFixtures, type Live, text } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const JOIN_CREDITS = SIMULATED_MEDIA_COST.join / SETTINGS.creditMicroUsd;
const LINES = "### Clip 1\nSteam rises from the cup. The camera pushes in slowly.\n\n### Clip 2\nLight passes over the counter. A still camera.";
const NO_END = { on: false, items: [], text: "", productId: null, discountId: null, language: null };
const money = (amount: number, language: "en" | "ar") => formatMoney(amount, "EGP", 2, language, "EG");

/** docs/features/ai-media.md, What goes on; docs/features/videos.md, What goes on a video */
describe("What is put on a picture and a video (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t);

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "ai_chat", "agents", "ai_media", "ai_video", "brand_assets"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    media().requests.length = 0;
    media().joins.length = 0;
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const { live, product } = commerceFixtures(() => t, fx, () => admin);
  const runner = () => t.app.get(TaskRunner, { strict: false });
  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const putOn = () => t.app.get(PutOn, { strict: false });
  const png = (r: number, width = 800, height = 600) => sharp({ create: { width, height, channels: 3, background: { r, g: 60, b: 20 } } }).png().toBuffer();
  /** The next writing of whoever is asked: the simulated model otherwise repeats what it was asked. */
  const writes = (writing: string) =>
    jest.spyOn(t.app.get<SimulatedTextModel>(TEXT_MODEL), "stream").mockImplementationOnce(async function* () {
      yield { type: "start", taskId: "task-1" };
      yield { type: "text", text: writing };
      yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
    });

  /** A published store with credits and a written brief: its team can work. */
  async function setUp() {
    const s = await live();
    const credits = 50_000;
    await fx.setPlanLimits(s.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    const balance = { monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now };
    await t.prisma.creditBalance.upsert({ where: { accountId: s.accountId }, create: { accountId: s.accountId, ...balance }, update: balance });
    await prepareWorkspace(t, s.browser, s.workspaceId);
    const team = `/v1/workspaces/${s.workspaceId}/team`;
    return { ...s, team, files: `/v1/workspaces/${s.workspaceId}/files` };
  }
  type Ready = Awaited<ReturnType<typeof setUp>>;
  const logo = async (a: Ready) => a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: await sharp({ create: { width: 300, height: 100, channels: 3, background: { r: 200, g: 0, b: 0 } } }).png().toBuffer(), name: "logo.png" }).expect(201);
  const photo = async (a: Ready, r: number) => (await a.browser.upload(a.files, { kind: "photo" }, { bytes: await png(r), name: `cup-${String(r)}.png`, type: "image/png" }).expect(201)).body.data.id as string;
  const options = async (a: Ready) => (await a.browser.get(`${a.team}/put-on/options`).expect(200)).body.data;
  const task = async (a: Ready, id: string) => (await a.browser.get(`${a.team}/tasks/${id}`).expect(200)).body.data;
  const discount = async (a: Live, body: object) => (await a.browser.post(`/v1/workspaces/${a.workspaceId}/discounts`, body).expect(201)).body.data as { id: string };
  /** A set at 1,200 EGP on sale at 960, and 20% off with the code WINTER on orders over 500. */
  async function catalog(a: Ready) {
    const set = await product(a, "Winter gift set", { price: 120000 });
    await a.browser.patch(`${set.at}/variants/${set.variantId}`, { salePrice: 96000 }).expect(200);
    const winter = await discount(a, { kind: "code", code: "winter", name: text(""), valueKind: "percent", value: 20, target: "order", minimumSubtotal: 50000 });
    return { set, winter };
  }
  /** A campaign whose approved plan is one Designer's task with `pictures` decided. */
  async function designer(a: Ready, pictures: object[]) {
    const { campaignId } = await startCampaign(a.browser, a.workspaceId, "Winter launch, push the gift sets");
    const campaign = `/v1/workspaces/${a.workspaceId}/campaigns/${campaignId}`;
    // The simulated model repeats the request, so a summary that is a plan in JSON comes back as the Team chat's answer.
    await a.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks: [{ role: "designer", what: "A picture of the set", products: [], waitsFor: null, brief: { pictures } }] }) }).expect(200);
    const planned = (await a.browser.post(`${campaign}/plan`).expect(200)).body.data;
    await a.browser.put(`${campaign}/summary`, { summary: "Gift sets first" }).expect(200);
    const approved = (await a.browser.post(`${campaign}/plan/approve`).expect(200)).body.data;
    return { planned, taskId: approved.tasks[0].id as string };
  }
  /** The middle pixel of a row of a picture, as [r, g, b]. */
  const pixel = async (bytes: Buffer, x: number, y: number) => [...(await sharp(bytes).extract({ left: x, top: y, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];

  /** docs/features/ai-and-chat.md, Reading (stage 12): "tote bag" found nothing in a store that sells a "Real leather tote", and the Team chat said it was not there. */
  it("the Team chat finds a product by the words the person used, says what the store has when none fits, and reads what can be put on", async () => {
    const a = await setUp();
    const { set } = await catalog(a);
    await product(a, "Leather wallet", { price: 30000 });
    const read = async (name: string, query: string) => (await t.app.get(WorkspaceReaders, { strict: false }).read({ workspaceId: a.workspaceId, accountId: a.accountId, managesMoney: true }, [{ name, query }]))[0]!.text;
    const found = JSON.parse(await read("products", "gift sets")) as Array<{ id: string }>;
    expect(found.map((each) => each.id)).toEqual([set.id]);
    expect(await read("product", "winter sets")).toContain(set.id);
    const near = JSON.parse(await read("products", "candle")) as { note: string; products: unknown[] };
    expect(near.note).toContain("No product has these words in its name");
    expect(near.products).toHaveLength(2);
    expect(await read("product", "candle")).toContain("Leather wallet");
    // Its reader is asked for by the name it is told under, whatever the case, and gives the store's address and the ids an "on" needs.
    for (const name of ["putOn", "puton"]) {
      const on = JSON.parse(await read(name, "")) as { storeLink: string; products: Array<{ id: string }> };
      expect(on.storeLink).toMatch(/^test-store-1\./);
      expect(on.products.map((each) => each.id)).toContain(set.id);
    }
  });

  it("gives a product or a discount the Team chat named by its name the id it has, and tells what else there is", async () => {
    const a = await setUp();
    const { set } = await catalog(a);
    const pictures = (productId: string | null) => ({ pictures: [{ shows: "It on a table", product: "winter  GIFT set", on: { items: ["price"], productId } }] });
    const named = async (productId: string | null) => {
      const { written, help } = await putOn().named(a.workspaceId, pictures(productId));
      expect(help).toContain(`Winter gift set = ${set.id}`);
      return (written as ReturnType<typeof pictures>).pictures[0]!.on.productId;
    };
    expect(await named("Winter gift set")).toBe(set.id);
    expect(await named(set.id)).toBe(set.id);
    // None named: the picture says which product it shows.
    expect(await named(null)).toBe(set.id);
    // A made-up id is no product of this store, and is not guessed.
    expect(await named("0e000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await named("winter-set")).toBeNull();
  });

  it("says what a workspace has to put on: its logo, the store's address and number, its products and discounts as they would be written", async () => {
    const a = await setUp();
    const { set, winter } = await catalog(a);
    const before = await options(a);
    expect(before).toMatchObject({ items: ["logo", "productName", "offer", "price", "text", "storeAddress", "whatsapp", "phone", "address"], places: ["headline", "band", "corner"], logo: false, whatsapp: null, phone: null, address: null, textMax: 60, endSeconds: 3 });
    // The store is public: its own address, without the scheme.
    expect(before.storeAddress).toMatch(/^test-store-1\./);
    expect(before.storeAddress).not.toContain("://");
    // The price the store's page shows now: the sale price, the old one crossed out. Written by the store's own formatter.
    expect(before.products).toEqual([{ id: set.id, name: { en: "Winter gift set", ar: "" }, price: { now: { en: money(96000, "en"), ar: money(96000, "ar") }, was: { en: money(120000, "en"), ar: money(120000, "ar") }, from: false } }]);
    // The offer is worded by the API from the discount's own facts.
    expect(before.discounts).toEqual([{ id: winter.id, offer: { en: `20% off on orders over ${money(50000, "en")} with code WINTER`, ar: expect.stringMatching(/^خصم .* بكود WINTER$/) }, state: "active" }]);

    await logo(a);
    await a.browser.put(`${a.base}/shipping/order-chat`, { phone: "0100 000 0001" }).expect(200);
    const after = await options(a);
    expect(after.logo).toBe(true);
    expect(after.whatsapp).toMatch(/^\+20\u00a0\d{3}\u00a0\d{3}\u00a0\d{4}$/);

    // A draft store has no address to send people to; the brief's link is used when it is a web address.
    await a.browser.delete(`/v1/workspaces/${a.workspaceId}/store/publish`).expect(200);
    const brief = await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: a.workspaceId } });
    await t.prisma.workspaceBrief.update({ where: { workspaceId: a.workspaceId }, data: { business: { ...(brief.business as object), sendTo: "https://www.shop.example.test/winter/" } } });
    expect((await options(a)).storeAddress).toBe("shop.example.test/winter");
    // What is not a web address is no address to draw.
    await t.prisma.workspaceBrief.update({ where: { workspaceId: a.workspaceId }, data: { business: { ...(brief.business as object), sendTo: "12 Test Street, Cairo" } } });
    expect((await options(a)).storeAddress).toBeNull();

    // Someone who cannot open the workspace reads nothing.
    const other = await fx.account("owner-2@example.test");
    await other.browser.get(`${a.team}/put-on/options`).expect(404);
  });

  it("reads each value from the store when a piece is made, and leaves off what is not there, saying why", async () => {
    const a = await setUp();
    const { set, winter } = await catalog(a);
    const choice = { items: ["productName", "offer", "price", "text", "storeAddress", "whatsapp"] as const, text: "Order today", productId: set.id, discountId: winter.id, language: "en" as const };
    const read = await putOn().valuesOf(a.workspaceId, { ...choice, items: [...choice.items] }, 1);
    expect(read.values).toEqual({ productName: "Winter gift set", offer: `20% off on orders over ${money(50000, "en")} with code WINTER`, price: { now: money(96000, "en"), was: money(120000, "en"), from: false }, text: "Order today", storeAddress: expect.stringMatching(/^test-store-1\./) });
    // The store takes no orders on a number yet: nothing is made up in its place.
    expect(read.leftOff).toEqual([{ picture: 1, item: "whatsapp", why: "no_number" }]);

    // In Arabic: the store's own formatter, and the name in the other language when it has none in this one.
    const arabic = await putOn().valuesOf(a.workspaceId, { ...choice, items: ["productName", "price"], language: "ar" }, null);
    expect(arabic.values).toEqual({ productName: "Winter gift set", price: { now: money(96000, "ar"), was: money(120000, "ar"), from: false } });

    // The price follows the store: the sale ends, and the next piece carries the price as it is then.
    await a.browser.patch(`${set.at}/variants/${set.variantId}`, { salePrice: null }).expect(200);
    expect((await putOn().valuesOf(a.workspaceId, { ...choice, items: ["price"] }, 1)).values).toEqual({ price: { now: money(120000, "en"), was: null, from: false } });

    // A discount that ended and a product that is gone are left off, each with its reason.
    await t.prisma.discount.update({ where: { id: winter.id }, data: { endedAt: t.clock.now() } });
    await t.prisma.product.update({ where: { id: set.id }, data: { archivedAt: t.clock.now() } });
    const later = await putOn().valuesOf(a.workspaceId, { ...choice, items: ["productName", "offer", "price"] }, 2);
    expect(later.values).toEqual({});
    expect(later.leftOff).toEqual([
      { picture: 2, item: "productName", why: "product_gone" },
      { picture: 2, item: "price", why: "product_gone" },
      { picture: 2, item: "offer", why: "discount_over" },
    ]);
    // Another workspace's product and discount are not this one's.
    const other = await fx.account("owner-2@example.test");
    const foreign = await putOn().valuesOf(other.workspaces[0]!.id, { ...choice, items: ["offer", "storeAddress"] }, null);
    expect(foreign.leftOff).toEqual(expect.arrayContaining([{ picture: null, item: "offer", why: "discount_gone" }]));
  });

  it("a campaign's picture carries the band decided in its brief, drawn after the picture is made; a value missing is said on the draft", async () => {
    const a = await setUp();
    const { set, winter } = await catalog(a);
    await logo(a);
    const on = { items: ["price", "offer", "productName", "whatsapp"], productId: set.id, discountId: winter.id, place: "band" };
    const { planned, taskId } = await designer(a, [{ shows: "The set on a wooden table", on }]);
    // The plan's line shows what was decided before anything is made, as the one reader built it.
    expect(planned.tasks[0].brief.pictures[0].on).toEqual({ items: ["productName", "offer", "price", "whatsapp"], text: "", productId: set.id, discountId: winter.id, language: null, place: "band" });

    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    const made = await task(a, taskId);
    expect(made.status).toBe("in_review");
    // The Designer was told to keep the band's place calm and to write no words (the simulated model repeats what it is asked).
    expect(made.draft.text).toContain("facts are put on it afterwards in a band across the bottom fifth");
    // No model was asked to draw a price, an offer or a name: none is in what the image model was sent beyond the task's own words.
    const sent = media().requests.filter((request) => request.kind === "image");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.prompt).not.toContain(money(96000, "en"));
    expect(sent[0]!.prompt).not.toContain("WINTER");
    // And every picture is asked for with the rule that nothing is written on it.
    expect(sent[0]!.prompt!.endsWith(PICTURE_WORDS_RULE)).toBe(true);
    // What the store does not have is left off and said.
    expect(made.draft.leftOff).toEqual([{ picture: 1, item: "whatsapp", why: "no_number" }]);
    expect(made.brief.pictures[0].on.items).toEqual(["productName", "offer", "price", "whatsapp"]);

    // The band is on the stored picture: its bottom is the band's ground from edge to edge, and the picture above it is as it was drawn.
    const stored = (await t.app.get(Files).pictureBytes(a.workspaceId, made.draft.fileId))!.bytes;
    const { width, height } = await sharp(stored).metadata();
    const [ground, above] = [await pixel(stored, 2, height - 2), await pixel(stored, width - 3, Math.round(height / 2))];
    expect(await pixel(stored, width - 3, height - 2)).toEqual(ground);
    expect(ground).not.toEqual(above);
    // Something is written in it: not every pixel of the band is its ground.
    const band = await sharp(stored).extract({ left: 0, top: Math.round(height * 0.86), width, height: height - Math.round(height * 0.86) }).removeAlpha().raw().toBuffer();
    let other = 0;
    for (let i = 0; i < band.length; i += 3) if (band[i] !== ground[0] || band[i + 1] !== ground[1] || band[i + 2] !== ground[2]) other++;
    expect(other).toBeGreaterThan(200);
  });

  it("a brief kept before this is read and made as before: a picture with nothing put on it", async () => {
    const a = await setUp();
    const { taskId } = await designer(a, [{ shows: "The set on a wooden table", products: [], format: "square" }]);
    expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
    const made = await task(a, taskId);
    expect(made).toMatchObject({ status: "in_review", brief: { pictures: [{ shows: "The set on a wooden table", on: null }] } });
    expect(made.draft.leftOff).toEqual([]);
    const stored = (await t.app.get(Files).pictureBytes(a.workspaceId, made.draft.fileId))!.bytes;
    const { width, height } = await sharp(stored).metadata();
    expect(await pixel(stored, 2, height - 2)).toEqual(await pixel(stored, Math.round(width / 2), Math.round(height / 2)));
  });

  describe("a video", () => {
    const work = (a: Ready) => `${a.team}/video-work`;
    const scenes = (...fileIds: string[]) => fileIds.map((fileId) => ({ kind: "picture", fileId }));
    const file = (id: string) => t.prisma.workspaceFile.findUniqueOrThrow({ where: { id } });

    it("carries the logo over every clip and an end card after the last, both put on by the join; it is that much longer", async () => {
      const a = await setUp();
      await logo(a);
      const [first, second] = [await photo(a, 10), await photo(a, 90)];
      const asked = (await a.browser.post(work(a), { scenes: scenes(first, second), on: { logo: true, end: { on: true, items: ["text", "storeAddress", "logo", "whatsapp"], text: "  Order   today " } } }).expect(201)).body.data;
      // What was decided is shown before anything is made, as the one reader built it.
      expect(asked.brief.video.on).toEqual({ logo: true, end: { on: true, items: ["logo", "text", "storeAddress", "whatsapp"], text: "Order today", productId: null, discountId: null, language: null } });

      writes(LINES);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const made = await task(a, asked.taskId);
      expect(made.status).toBe("in_review");

      // One join: the two clips, the logo on a see-through frame of the video's size, and the card as a still for three seconds.
      expect(media().joins).toHaveLength(1);
      const join = media().joins[0]!;
      expect(join).toMatchObject({ refs: [expect.stringMatching(/^simulated-clip:/), expect.stringMatching(/^simulated-clip:/)], width: 720, height: 1280 });
      expect(looksLike(join.overlay!, "png")).toBe(true);
      expect(await sharp(join.overlay!).metadata()).toMatchObject({ width: 720, height: 1280, hasAlpha: true });
      // See-through everywhere but the logo's corner.
      const alpha = await sharp(join.overlay!).extractChannel("alpha").raw().toBuffer();
      expect(alpha[alpha.length - 1]).toBe(0);
      expect(alpha.some((value) => value > 0)).toBe(true);
      expect(join.ending!.seconds).toBe(3);
      expect(await sharp(join.ending!.picture).metadata()).toMatchObject({ format: "png", width: 720, height: 1280, hasAlpha: false });
      // No video model was asked to draw any of it.
      for (const clip of media().requests.filter((request) => request.kind === "video")) expect(clip.prompt).not.toContain("Order today");

      // Two clips of five seconds and the card's three.
      expect(await file(made.draft.fileId)).toMatchObject({ width: 720, height: 1280, durationMs: 13_000 });
      // The store takes no orders on a number: left off the card, and said.
      expect(made.draft.leftOff).toEqual([{ picture: null, item: "whatsapp", why: "no_number" }]);
    });

    it("of one scene is joined only when something is put on it, and a business with no logo is told its video has none", async () => {
      const a = await setUp();
      const only = await photo(a, 10);
      const ask = async (on?: object) => (await a.browser.post(work(a), { scenes: scenes(only), ...(on ? { on } : {}) }).expect(201)).body.data;
      const one = "### Clip 1\nSteam rises from the cup.";

      // No logo in the brand kit: nothing is laid on, nothing is joined, and the draft says the logo was left off.
      const bare = await ask();
      expect(bare.brief.video.on).toEqual({ logo: true, end: NO_END });
      writes(one);
      await runner().runWorkspace(a.workspaceId);
      expect(media().joins).toHaveLength(0);
      const first = await task(a, bare.taskId);
      expect(first.draft.leftOff).toEqual([{ picture: null, item: "logo", why: "no_logo" }]);
      expect(await file(first.draft.fileId)).toMatchObject({ durationMs: 5_000 });

      // With a logo, its one clip goes through the join's work to have it laid on, and that is paid for.
      await logo(a);
      const marked = await ask();
      const before = (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly;
      writes(one);
      await runner().runWorkspace(a.workspaceId);
      expect(media().joins).toHaveLength(1);
      expect(media().joins[0]).toMatchObject({ refs: [expect.stringMatching(/^simulated-clip:/)], ending: null });
      expect(media().joins[0]!.overlay).not.toBeNull();
      const second = await task(a, marked.taskId);
      expect(second.draft.leftOff).toEqual([]);
      expect(await file(second.draft.fileId)).toMatchObject({ durationMs: 5_000 });
      const spent = before - (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly;
      expect(spent).toBe(second.draft.credits);
      expect(second.draft.credits).toBeGreaterThanOrEqual(JOIN_CREDITS);

      // Switched off by the person: the bare clip again.
      media().joins.length = 0;
      const off = await ask({ logo: false });
      writes(one);
      await runner().runWorkspace(a.workspaceId);
      expect(media().joins).toHaveLength(0);
      expect((await task(a, off.taskId)).draft.leftOff).toEqual([]);
    });

    it("that loops has no end card and no logo, whatever was asked with it", async () => {
      const a = await setUp();
      await logo(a);
      const [first, second] = [await photo(a, 10), await photo(a, 90)];
      const asked = (await a.browser.post(work(a), { loop: true, scenes: scenes(first, second), on: { end: { on: true, items: ["logo", "storeAddress"] } } }).expect(201)).body.data;
      expect(asked.brief.video.on).toEqual({ logo: false, end: NO_END });
      writes(LINES);
      await runner().runWorkspace(a.workspaceId);
      expect(media().joins).toEqual([{ refs: [expect.any(String), expect.any(String)], width: 720, height: 1280, overlay: null, ending: null, scrub: false }]);
      const made = await task(a, asked.taskId);
      expect(made.draft.leftOff).toEqual([]);
      expect(await file(made.draft.fileId)).toMatchObject({ durationMs: 10_000 });
    });

    it("whose storyboard was kept before this is still read: it carries the logo, and no end card", async () => {
      const a = await setUp();
      await logo(a);
      const [first, second] = [await photo(a, 10), await photo(a, 90)];
      const asked = (await a.browser.post(work(a), { scenes: scenes(first, second) }).expect(201)).body.data;
      // As it was stored before 2026-12-25: nothing said of what goes on.
      const kept = await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: asked.taskId }, select: { brief: true } });
      const before = Object.fromEntries(Object.entries((kept.brief as { video: Record<string, unknown> }).video).filter(([key]) => key !== "on"));
      await t.prisma.campaignTask.update({ where: { id: asked.taskId }, data: { brief: { video: before } as never } });
      expect((await task(a, asked.taskId)).brief.video.on).toEqual({ logo: true, end: NO_END });
      writes(LINES);
      await runner().runWorkspace(a.workspaceId);
      expect(media().joins).toHaveLength(1);
      expect(media().joins[0]!.overlay).not.toBeNull();
      expect(media().joins[0]!.ending).toBeNull();
      const made = await task(a, asked.taskId);
      expect(made.status).toBe("in_review");
      expect(await file(made.draft.fileId)).toMatchObject({ durationMs: 10_000 });
    });

    it("refuses an item that is not one, and a free line that is too long", async () => {
      const a = await setUp();
      const only = await photo(a, 10);
      expect((await a.browser.post(work(a), { scenes: scenes(only), on: { end: { on: true, items: ["banner"] } } }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.post(work(a), { scenes: scenes(only), on: { end: { on: true, items: ["text"], text: "x".repeat(61) } } }).expect(400)).body.errorCode).toBe("validation_failed");
    });
  });
});

import sharp from "sharp";
import { SIMULATED_MEDIA_COST, type SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { Briefs, BusinessDetails } from "@/modules/core/brief/brief.module";
import { Files } from "@/modules/core/files/files.module";
import { SitesCache } from "@/modules/core/sites/sites.module";
import { PutOn, TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { CAIRO, commerceFixtures, STOREFRONT_KEY } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const AREA = CAIRO.areas[0]!;
const ADDRESS = { governorate: "CAI", area: AREA.key, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" };
const WEEK = { days: { "0": [{ from: "10:00", to: "18:00" }], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] } };
const DETAILS = { phone: "0100 123 4567", whatsapp: "0111 222 3334", email: "Hello@Test-Shop-1.example", address: ADDRESS, hours: WEEK, showAddress: false };
const PLACE = { en: `${AREA.name.en}, ${CAIRO.name.en}`, ar: `${AREA.name.ar}، ${CAIRO.name.ar}` };

/** docs/features/business-details.md */
describe("A business's details (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t);

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront", "ai_chat", "agents", "ai_media", "brand_assets"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const { live, product, ways, shop, placing } = commerceFixtures(() => t, fx, () => admin);
  const at = (workspaceId: string) => `/v1/workspaces/${workspaceId}/business-details`;
  const site = async (storeId: string) => (await t.http().get("/v1/storefront/store/site").set("x-orvistra-internal-key", STOREFRONT_KEY).set("x-orvistra-store-id", storeId).expect(200)).body.data;
  const putOn = () => t.app.get(PutOn, { strict: false });
  const options = async (browser: Browser, workspaceId: string) => (await browser.get(`/v1/workspaces/${workspaceId}/team/put-on/options`).expect(200)).body.data;

  it("is read by everyone in the workspace and changed by the owner and admins; a change is audited by the names of what changed, never a value", async () => {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    // Nothing typed yet.
    expect((await a.browser.get(at(workspaceId)).expect(200)).body.data).toEqual({ phone: null, whatsapp: null, email: null, address: null, hours: null, showAddress: false, canEdit: true, updatedAt: null });

    const saved = (await a.browser.put(at(workspaceId), DETAILS).expect(200)).body.data;
    expect(saved).toEqual({ phone: "+201001234567", whatsapp: "+201112223334", email: "hello@test-shop-1.example", address: { ...ADDRESS, areaText: null }, hours: WEEK, showAddress: false, canEdit: true, updatedAt: t.clock.now().toISOString() });

    // A member reads everything typed (the address too, while it is private) and changes nothing; an admin does.
    const member = await fx.member(a.accountId, [workspaceId]);
    expect((await member.browser.get(at(workspaceId)).expect(200)).body.data).toMatchObject({ phone: "+201001234567", address: { street: "12 Test Street" }, canEdit: false });
    expect((await member.browser.put(at(workspaceId), { ...DETAILS, phone: "" }).expect(403)).body.errorCode).toBe("forbidden");
    const second = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
    await second.browser.put(at(workspaceId), { ...DETAILS, showAddress: true }).expect(200);
    // The member's own other workspace, and another account, see none of it.
    await member.browser.get(at(a.workspaces[1]!.id)).expect(404);
    const other = await fx.account("owner-2@example.test");
    await other.browser.get(at(workspaceId)).expect(404);
    await other.browser.put(at(workspaceId), DETAILS).expect(404);
    expect((await other.browser.get(at(other.workspaces[0]!.id)).expect(200)).body.data.phone).toBeNull();
    await t.http().get(at(workspaceId)).expect(401);

    const owner = await t.prisma.user.findUniqueOrThrow({ where: { email: "owner-1@example.test" } });
    const events = await t.prisma.auditEvent.findMany({ where: { action: "workspace.business_details_changed" }, orderBy: { occurredAt: "asc" } });
    expect(events.map((event) => [event.actorId, event.targetId, event.before, event.after])).toEqual([
      [owner.id, workspaceId, { showAddress: false }, { showAddress: false, fields: "phone,whatsapp,email,address,hours" }],
      [second.userId, workspaceId, { showAddress: false }, { showAddress: true, fields: "showAddress" }],
    ]);
    expect(JSON.stringify(events)).not.toMatch(/0100|1001234567|test-shop-1|Test Street/);
    // Saving the same again writes nothing.
    await a.browser.put(at(workspaceId), { ...DETAILS, showAddress: true }).expect(200);
    expect(await t.prisma.auditEvent.count({ where: { action: "workspace.business_details_changed" } })).toBe(2);

    // The account's export has them as typed, for a workspace that saved some. Left out or empty clears.
    const exported = await t.app.get(BusinessDetails, { strict: false }).exportFor(a.workspaces.map((w) => w.id));
    expect(exported).toEqual([expect.objectContaining({ workspaceId, phone: "+201001234567", address: expect.objectContaining({ street: "12 Test Street" }), showAddress: true })]);
    expect((await a.browser.put(at(workspaceId), { showAddress: false }).expect(200)).body.data).toMatchObject({ phone: null, whatsapp: null, email: null, address: null, hours: null, showAddress: false });
  });

  it("keeps a landline as the phone, whole everywhere the phone is read", async () => {
    const s = await live();
    const saved = (await s.browser.put(at(s.workspaceId), { phone: "02 2735 4433", showAddress: false }).expect(200)).body.data;
    expect(saved.phone).toBe("+20227354433");
    expect((await site(s.storeId)).facts.contact).toMatchObject({ phone: "+20227354433", whatsapp: null });
    const choice = { items: ["phone"] as Array<"phone">, text: "", productId: null, discountId: null, language: "ar" as const };
    expect((await putOn().valuesOf(s.workspaceId, choice, null)).values).toEqual({ phone: "+20\u00a02\u00a02735\u00a04433" });
    expect((await s.browser.put(at(s.workspaceId), { whatsapp: "02 2735 4433", showAddress: false }).expect(400)).body.details).toEqual([{ field: "whatsapp", rule: "invalid" }]);
  });

  it("refuses what is not a phone, an email, a place of the list or a map link, each under its field", async () => {
    const a = await fx.account();
    const url = at(a.workspaces[0]!.id);
    const bad = await a.browser.put(url, { phone: "12345", whatsapp: "0221234567", email: "nobody", address: { governorate: "CAI", area: "not-an-area", street: " ", mapsLink: "https://example.test/map" }, showAddress: false }).expect(400);
    expect(bad.body.errorCode).toBe("validation_failed");
    expect(bad.body.details).toEqual(expect.arrayContaining([
      { field: "phone", rule: "invalid" },
      { field: "whatsapp", rule: "invalid" },
      { field: "email", rule: "invalid" },
      { field: "address.street", rule: "required" },
      { field: "address.area", rule: "unknown" },
      { field: "address.mapsLink", rule: "not_a_map" },
    ]));
    // An address is shown only when there is one.
    expect((await a.browser.put(url, { phone: "01001234567", showAddress: true }).expect(400)).body.details).toEqual([{ field: "showAddress", rule: "needs_address" }]);
    expect((await a.browser.put(url, { hours: { days: { "0": [{ from: "18:00", to: "10:00" }] } }, showAddress: false }).expect(400)).body.details).toEqual([{ field: "hours", rule: "invalid" }]);
    // What is not part of it is refused by the API's own check.
    await a.browser.put(url, { showAddress: false, country: "EG" }).expect(400);
    await a.browser.put(url, {}).expect(400);
    expect(await t.prisma.businessDetails.count()).toBe(0);
  });

  it("a private address reaches no reader: not the store's pages, not what is put on a piece, not the brief the team reads; shown, it reaches each", async () => {
    const s = await live();
    await prepareWorkspace(t, s.browser, s.workspaceId);
    const cleared = jest.spyOn(t.app.get(SitesCache, { strict: false }), "clear");
    await s.browser.put(at(s.workspaceId), DETAILS).expect(200);
    // The store's kept pages are forgotten with the save.
    expect(cleared).toHaveBeenCalledWith(s.storeId, ["test-store-1"], []);

    // The store's pages: the phone, WhatsApp, email and hours; no address at all.
    const hidden = (await site(s.storeId)).facts.contact;
    expect(hidden).toEqual({ phone: "+201001234567", whatsapp: "+201112223334", email: "hello@test-shop-1.example", address: null, hours: WEEK });
    // What can be put on a piece: the phone; the address is not offered and, asked for, is left off with its reason.
    expect(await options(s.browser, s.workspaceId)).toMatchObject({ items: ["logo", "productName", "offer", "price", "text", "storeAddress", "whatsapp", "phone", "address"], phone: "+20\u00a0100\u00a0123\u00a04567", address: null });
    const choice = { items: ["phone", "address"] as Array<"phone" | "address">, text: "", productId: null, discountId: null, language: "en" as const };
    expect(await putOn().valuesOf(s.workspaceId, choice, 1)).toEqual({ language: "en", values: { phone: "+20\u00a0100\u00a0123\u00a04567" }, drawn: ["phone"], leftOff: [{ picture: 1, item: "address", why: "no_place" }] });
    // The brief: a Contact block with what is public only.
    const brief = await t.app.get(Briefs, { strict: false }).compiled(s.workspaceId);
    expect(brief).toContain("Contact (public; the only contact details to state):\n- Phone: +201001234567\n- WhatsApp: +201112223334\n- Email: hello@test-shop-1.example\n- Hours:");
    expect(brief).not.toMatch(/Test Street|test pharmacy|maps\.app/);
    expect(brief).not.toContain(AREA.name.en);

    await s.browser.put(at(s.workspaceId), { ...DETAILS, showAddress: true }).expect(200);
    expect(cleared).toHaveBeenCalledTimes(2);
    expect((await site(s.storeId)).facts.contact.address).toEqual({ governorate: { key: "CAI", name: CAIRO.name }, area: { key: AREA.key, name: AREA.name }, street: "12 Test Street", landmark: "Beside the test pharmacy", mapsLink: "https://maps.app.goo.gl/test1" });
    expect((await options(s.browser, s.workspaceId)).address).toEqual(PLACE);
    // One short line, in the piece's language: the area and the governorate, never the street.
    expect((await putOn().valuesOf(s.workspaceId, choice, 1)).values).toEqual({ phone: "+20\u00a0100\u00a0123\u00a04567", place: PLACE.en });
    expect((await putOn().valuesOf(s.workspaceId, { ...choice, language: "ar" }, 1)).values).toEqual({ phone: "+20\u00a0100\u00a0123\u00a04567", place: PLACE.ar });
    expect(await t.app.get(Briefs, { strict: false }).compiled(s.workspaceId)).toContain(`- Address: 12 Test Street, Beside the test pharmacy, ${PLACE.en}\n- Map: https://maps.app.goo.gl/test1`);

    // Private again: gone everywhere with the save.
    await s.browser.put(at(s.workspaceId), DETAILS).expect(200);
    expect((await site(s.storeId)).facts.contact.address).toBeNull();
    expect((await options(s.browser, s.workspaceId)).address).toBeNull();
    // A business with nothing typed: every reader has nothing, and says why.
    await s.browser.put(at(s.workspaceId), { showAddress: false }).expect(200);
    expect((await site(s.storeId)).facts.contact).toEqual({ phone: null, whatsapp: null, email: null, address: null, hours: null });
    expect((await putOn().valuesOf(s.workspaceId, choice, null)).leftOff).toEqual([{ picture: null, item: "phone", why: "no_phone" }, { picture: null, item: "address", why: "no_place" }]);
    expect(await t.app.get(Briefs, { strict: false }).compiled(s.workspaceId)).not.toContain("Contact (public");
  });

  it("the store's order number is its own, and the business's WhatsApp while it has none", async () => {
    const s = await live();
    const [courier] = await ways(s);
    const bag = await product(s, "Test bag");
    const store = shop(s.storeId);
    const token = (await store.add(undefined, { variantId: bag.variantId, quantity: 1 }).expect(201)).body.data.token as string;
    const shipping = async () => (await s.browser.get(`${s.base}/shipping`).expect(200)).body.data;
    // Neither: no order through chat, and nothing to put on a piece.
    expect((await store.cart(token).expect(200)).body.data.chatOffered).toBe(false);
    expect(await shipping()).toMatchObject({ orderChatPhone: null, orderChatDefault: null });
    expect((await options(s.browser, s.workspaceId)).whatsapp).toBeNull();

    // The business's WhatsApp is the number, with nothing copied into the store.
    await s.browser.put(at(s.workspaceId), { whatsapp: "0111 222 3334", showAddress: false }).expect(200);
    expect((await store.cart(token).expect(200)).body.data.chatOffered).toBe(true);
    expect(await shipping()).toMatchObject({ orderChatPhone: null, orderChatDefault: "+201112223334" });
    expect((await options(s.browser, s.workspaceId)).whatsapp).toBe("+20\u00a0111\u00a0222\u00a03334");
    const placed = (await store.place(token, placing(courier!.id, 15000, { channel: "chat" })).expect(200)).body.data;
    expect(placed.chatPhone).toBe("+201112223334");
    expect((await t.prisma.store.findUniqueOrThrow({ where: { id: s.storeId } })).orderChatPhone).toBeNull();

    // The store's own number wins once it is set, and the order's page follows. The kept pages are forgotten with it.
    const cleared = jest.spyOn(t.app.get(SitesCache, { strict: false }), "clear");
    await s.browser.put(`${s.base}/shipping/order-chat`, { phone: "0100 000 0001" }).expect(200);
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(cleared).toHaveBeenCalledWith(s.storeId, ["test-store-1"], []);
    // The same number again changes no page.
    await s.browser.put(`${s.base}/shipping/order-chat`, { phone: "+201000000001" }).expect(200);
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(await shipping()).toMatchObject({ orderChatPhone: "+201000000001", orderChatDefault: null });
    expect((await options(s.browser, s.workspaceId)).whatsapp).toBe("+20\u00a0100\u00a0000\u00a00001");
    expect((await store.order(placed.reference, placed.token).expect(200)).body.data.chatPhone).toBe("+201000000001");
    // Cleared, it is the business's again.
    await s.browser.put(`${s.base}/shipping/order-chat`, { phone: "" }).expect(200);
    expect((await store.order(placed.reference, placed.token).expect(200)).body.data.chatPhone).toBe("+201112223334");
  });

  it("a campaign's picture carries the business's phone and where it is, drawn after the picture is made", async () => {
    const s = await live();
    const credits = 50_000;
    await fx.setPlanLimits(s.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    const balance = { monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now };
    await t.prisma.creditBalance.upsert({ where: { accountId: s.accountId }, create: { accountId: s.accountId, ...balance }, update: balance });
    await prepareWorkspace(t, s.browser, s.workspaceId);
    await s.browser.put(at(s.workspaceId), { ...DETAILS, showAddress: false }).expect(200);
    const media = t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
    media.requests.length = 0;

    const make = async (goal: string) => {
      const { campaignId } = await startCampaign(s.browser, s.workspaceId, goal);
      const campaign = `/v1/workspaces/${s.workspaceId}/campaigns/${campaignId}`;
      // The simulated model repeats the request, so a summary that is a plan in JSON comes back as the Team chat's answer.
      await s.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks: [{ role: "designer", what: "A picture of the shop", products: [], waitsFor: null, brief: { pictures: [{ shows: "The shop's counter", on: { items: ["address", "phone"] } }] } }] }) }).expect(200);
      const planned = (await s.browser.post(`${campaign}/plan`).expect(200)).body.data;
      expect(planned.tasks[0].brief.pictures[0].on.items).toEqual(["phone", "address"]);
      await s.browser.put(`${campaign}/summary`, { summary: "Come by the shop" }).expect(200);
      const taskId = (await s.browser.post(`${campaign}/plan/approve`).expect(200)).body.data.tasks[0].id as string;
      expect(await t.app.get(TaskRunner, { strict: false }).runWorkspace(s.workspaceId)).toBe(1);
      return (await s.browser.get(`/v1/workspaces/${s.workspaceId}/team/tasks/${taskId}`).expect(200)).body.data;
    };

    // Private: the phone is drawn, the address is left off and said on the draft.
    const kept = await make("Bring people to the shop this week");
    expect(kept.status).toBe("in_review");
    expect(kept.draft.leftOff).toEqual([{ picture: 1, item: "address", why: "no_place" }]);
    // No model is asked to draw a number or a place: neither is in what the image model was sent.
    expect(media.requests.filter((request) => request.kind === "image").every((request) => !(request.prompt ?? "").includes("1001234567") && !(request.prompt ?? "").includes(AREA.name.en))).toBe(true);
    const stored = (await t.app.get(Files).pictureBytes(s.workspaceId, kept.draft.fileId))!.bytes;
    const { width, height } = await sharp(stored).metadata();
    const pixel = async (left: number, top: number) => [...(await sharp(stored).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
    // The band is on the stored picture, edge to edge.
    expect(await pixel(2, height - 2)).toEqual(await pixel(width - 3, height - 2));
    expect(await pixel(2, height - 2)).not.toEqual(await pixel(width - 3, Math.round(height / 2)));

    await s.browser.put(at(s.workspaceId), { ...DETAILS, showAddress: true }).expect(200);
    const shown = await make("Bring people to the shop next week");
    expect(shown.status).toBe("in_review");
    expect(shown.draft.leftOff).toEqual([]);
    expect(SIMULATED_MEDIA_COST.image).toBeGreaterThan(0);
  });
});

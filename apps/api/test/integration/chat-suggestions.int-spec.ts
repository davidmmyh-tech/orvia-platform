import { accountsFixtures } from "./accounts-fixtures";
import { commerceFixtures } from "./commerce-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 86_400_000;

/** docs/features/ai-and-chat.md, Suggestions */
describe("What a new chat suggests (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t);
  const shop = commerceFixtures(() => t, fx, () => admin);

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["agents", "ai_chat", "customer_subscriptions", "sites", "storefront"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  const suggested = async (browser: Browser, workspaceId: string) => (await browser.get(`/v1/workspaces/${workspaceId}/chat/suggestions`).expect(200)).body.data.items as Array<{ kind: string; ref: string; name: { en: string; ar: string }; at: string | null }>;
  const discount = (storeId: string, code: string, startsIn: number, endsIn: number) => {
    const now = t.clock.now().getTime();
    return t.prisma.discount.create({ data: { storeId, kind: "code", code, name: { en: "", ar: "" }, valueKind: "percent", value: 10, target: "order", startsAt: new Date(now + startsIn * DAY), endsAt: new Date(now + endsIn * DAY), createdAt: new Date(now), updatedAt: new Date(now) } });
  };
  const campaign = (workspaceId: string, goal: string) => t.prisma.campaign.create({ data: { workspaceId, goal, title: goal, createdAt: t.clock.now(), updatedAt: t.clock.now() } });

  it("says what the store and the calendar show, what matters most first, and calls no model", async () => {
    const s = await shop.live();
    expect(await suggested(s.browser, s.workspaceId)).toEqual([]);
    const tote = await shop.product(s, "Leather tote");
    const ending = await discount(s.storeId, "LAST10", -5, 2);
    await discount(s.storeId, "FAR10", 20, 30);
    const now = t.clock.now();
    await t.prisma.socialAccount.create({ data: { workspaceId: s.workspaceId, channel: "instagram", provider: "simulated", accountRef: "test-1", connectedAt: now, updatedAt: now } });
    const found = await suggested(s.browser, s.workspaceId);
    expect(found.map(({ kind, ref }) => [kind, ref])).toEqual([["discount_ending", ending.id], ["new_product", tote.id], ["quiet_week", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)]]);
    expect(found[0]).toMatchObject({ name: { en: "LAST10", ar: "LAST10" }, at: ending.endsAt!.toISOString() });
    expect(await t.prisma.aiCall.count()).toBe(0);
  });

  it("leaves out what a campaign already names, what is old, and what another workspace has", async () => {
    const s = await shop.live();
    const tote = await shop.product(s, "Leather tote");
    await discount(s.storeId, "EID20", 3, 9);
    expect((await suggested(s.browser, s.workspaceId)).map((each) => each.kind)).toEqual(["discount_starting", "new_product"]);
    await campaign(s.workspaceId, "Announce eid20 for our leather tote");
    expect(await suggested(s.browser, s.workspaceId)).toEqual([]);
    await t.prisma.campaign.deleteMany({});
    await t.prisma.product.update({ where: { id: tote.id }, data: { publishedAt: new Date(t.clock.now().getTime() - 15 * DAY) } });
    expect((await suggested(s.browser, s.workspaceId)).map((each) => each.kind)).toEqual(["discount_starting"]);

    const other = await fx.account("owner-2@example.test");
    expect(await suggested(other.browser, other.workspaces[0]!.id)).toEqual([]);
    await other.browser.get(`/v1/workspaces/${s.workspaceId}/chat/suggestions`).expect(404);
  });

  it("says nothing of an area that is switched off", async () => {
    const s = await shop.live();
    await shop.product(s, "Leather tote");
    await t.setFlag("sites", false);
    expect(await suggested(s.browser, s.workspaceId)).toEqual([]);
  });
});

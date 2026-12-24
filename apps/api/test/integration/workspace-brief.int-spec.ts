// First: real log lines are written, so the spec can check them for leaks.
import { savedEnv } from "./customer-auth.env";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

const BUSINESS = { offer: "  Handmade  leather bags ", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
const AUDIENCE = { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" };
const VOICE = { tones: ["warm", "premium"], wordsToUse: [" handmade ", "Handmade", ""], wordsToAvoid: [], emoji: "few", sample: null };
const PRODUCT = { name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", isKey: true };

/** docs/features/workspace-brief.md */
describe("Workspace brief (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let admin: Browser;
  const logs: string[] = [];
  let writeSpy: jest.SpyInstance;

  beforeAll(async () => {
    writeSpy = jest.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      logs.push(String(chunk));
      return true;
    });
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("workspace_brief", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterAll(async () => {
    writeSpy.mockRestore();
    process.env.TRUST_PROXY = savedEnv.TRUST_PROXY;
    process.env.LOG_LEVEL = savedEnv.LOG_LEVEL;
    await t.app.close();
  });

  async function setUp() {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, brief: `/v1/workspaces/${workspaceId}/brief` };
  }

  /** Credits to draft with. */
  async function withCredits(accountId: string, credits = 100) {
    await fx.setPlanLimits(accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
  }

  describe("the brand's name", () => {
    it("is the workspace's name until one is saved in the business section, and again once it is cleared", async () => {
      const a = await setUp();
      const workspaceName = a.workspaces[0]!.name;
      expect((await a.browser.get(a.brief).expect(200)).body.data.brandName).toBe(workspaceName);
      expect((await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200)).body.data).toMatchObject({ brandName: workspaceName, business: { name: null } });

      const named = (await a.browser.put(`${a.brief}/business`, { ...BUSINESS, name: "  Test  Brand 1 " }).expect(200)).body.data;
      expect(named).toMatchObject({ brandName: "Test Brand 1", business: { name: "Test Brand 1" } });
      // Renaming the workspace does not change a name that was given.
      await t.prisma.workspace.update({ where: { id: a.workspaceId }, data: { name: "Test Business 77" } });
      expect((await a.browser.get(a.brief).expect(200)).body.data.brandName).toBe("Test Brand 1");

      for (const name of ["   ", null]) {
        expect((await a.browser.put(`${a.brief}/business`, { ...BUSINESS, name }).expect(200)).body.data).toMatchObject({ brandName: "Test Business 77", business: { name: null } });
      }
      expect((await a.browser.put(`${a.brief}/business`, { ...BUSINESS, name: "x".repeat(81) }).expect(400)).body.details).toEqual([{ field: "name", rule: "maxLength" }]);
    });
  });

  describe("reading and saving", () => {
    it("starts empty; the owner saves a section at a time; it is ready once the business, a product, the audience and the voice are done", async () => {
      const a = await setUp();
      const empty = (await a.browser.get(a.brief).expect(200)).body.data;
      expect(empty).toMatchObject({ business: null, products: [], audience: null, voice: null, goals: null, channels: null, rules: null, ready: false, canEdit: true, draft: "open", updatedAt: null });
      expect(empty.done).toEqual({ business: false, products: false, audience: false, voice: false, goals: false, channels: false, rules: false });

      // Texts are cleaned; lists lose their empty and repeated items.
      const saved = (await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200)).body.data;
      expect(saved.business).toEqual({ ...BUSINESS, name: null, sendTo: null, offer: "Handmade leather bags" });
      // Where to send people: optional, kept as written, emptied by a blank, and capped.
      const linked = (await a.browser.put(`${a.brief}/business`, { ...BUSINESS, sendTo: "  https://testbusiness1.example/shop " }).expect(200)).body.data;
      expect(linked.business.sendTo).toBe("https://testbusiness1.example/shop");
      expect((await a.browser.put(`${a.brief}/business`, { ...BUSINESS, sendTo: "   " }).expect(200)).body.data.business.sendTo).toBeNull();
      expect((await a.browser.put(`${a.brief}/business`, { ...BUSINESS, sendTo: "x".repeat(201) }).expect(400)).body.details).toEqual([{ field: "sendTo", rule: "maxLength" }]);
      expect(saved).toMatchObject({ ready: false, done: { business: true, products: false } });
      await a.browser.put(`${a.brief}/audience`, AUDIENCE).expect(200);
      expect((await a.browser.put(`${a.brief}/voice`, VOICE).expect(200)).body.data.voice.wordsToUse).toEqual(["handmade"]);
      expect((await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: a.workspaceId } })).readyAt).toBeNull();

      const product = (await a.browser.post(`${a.brief}/products`, PRODUCT).expect(201)).body.data;
      expect(product).toEqual({ id: expect.any(String), ...PRODUCT, priceRange: null, link: null });
      const ready = (await a.browser.get(a.brief).expect(200)).body.data;
      expect(ready).toMatchObject({ ready: true, products: [product], done: { business: true, products: true, audience: true, voice: true, goals: false } });
      const row = await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: a.workspaceId } });
      expect(row).toMatchObject({ updatedById: a.owner.id });
      expect(row.readyAt).not.toBeNull();

      // The optional sections.
      await a.browser.put(`${a.brief}/goals`, { mainGoal: "sales", seasons: ["ramadan"], ownDates: " " }).expect(200);
      await a.browser.put(`${a.brief}/channels`, { items: [{ channel: "instagram", handle: "@testbusiness1" }, { channel: "other", handle: "Snapchat" }, { channel: "other", handle: "Threads" }] }).expect(200);
      const all = (await a.browser.put(`${a.brief}/rules`, { neverSay: ["No prices in captions"], competitors: null, difference: "Made after the order" }).expect(200)).body.data;
      expect(all.goals).toEqual({ mainGoal: "sales", seasons: ["ramadan"], ownDates: null });
      expect(all.done).toEqual({ business: true, products: true, audience: true, voice: true, goals: true, channels: true, rules: true });

      // Another workspace of the account has its own brief.
      expect((await a.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/brief`).expect(200)).body.data).toMatchObject({ business: null, products: [], ready: false });
    });

    it("products are changed and removed one at a time; removing the last makes the brief incomplete again", async () => {
      const a = await setUp();
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await a.browser.put(`${a.brief}/audience`, AUDIENCE).expect(200);
      await a.browser.put(`${a.brief}/voice`, VOICE).expect(200);
      const product = (await a.browser.post(`${a.brief}/products`, PRODUCT).expect(201)).body.data;

      const changed = (await a.browser.put(`${a.brief}/products/${product.id}`, { ...PRODUCT, name: " Weekend bag ", priceRange: "1,200 to 1,800 EGP", link: "https://example.test/weekend", isKey: false }).expect(200)).body.data;
      expect(changed).toEqual({ id: product.id, name: "Weekend bag", description: PRODUCT.description, difference: PRODUCT.difference, priceRange: "1,200 to 1,800 EGP", link: "https://example.test/weekend", isKey: false });
      expect((await a.browser.put(`${a.brief}/products/${product.id}`, { ...PRODUCT, link: "example.test" }).expect(400)).body.details).toEqual([{ field: "link", rule: "isUrl" }]);
      await a.browser.put(`${a.brief}/products/00000000-0000-4000-8000-000000000000`, PRODUCT).expect(404);

      await a.browser.delete(`${a.brief}/products/${product.id}`).expect(204);
      await a.browser.delete(`${a.brief}/products/${product.id}`).expect(404);
      expect((await a.browser.get(a.brief).expect(200)).body.data).toMatchObject({ ready: false, products: [] });
      expect((await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: a.workspaceId } })).readyAt).toBeNull();
    });

    it("holds at most 50 products", async () => {
      const a = await setUp();
      const now = t.clock.now();
      await t.prisma.briefProduct.createMany({ data: Array.from({ length: 50 }, (_, index) => ({ workspaceId: a.workspaceId, name: `Product ${index}`, description: "A product", difference: "Its own", createdAt: now, updatedAt: now })) });
      expect((await a.browser.post(`${a.brief}/products`, PRODUCT).expect(409)).body.errorCode).toBe("brief_products_full");
    });

    it("refuses what breaks the rules, naming the field", async () => {
      const a = await setUp();
      const details = async (path: string, body: object) => (await a.browser.put(`${a.brief}/${path}`, body).expect(400)).body.details as Array<{ field: string; rule: string }>;

      expect(await details("business", { ...BUSINESS, category: "weapons" })).toEqual([expect.objectContaining({ field: "category" })]);
      expect(await details("business", { ...BUSINESS, sellsVia: [] })).toEqual([expect.objectContaining({ field: "sellsVia" })]);
      expect(await details("business", { ...BUSINESS, offer: "x".repeat(201) })).toEqual([{ field: "offer", rule: "maxLength" }]);
      expect(await details("audience", { ...AUDIENCE, dialect: null })).toEqual([{ field: "dialect", rule: "needed_for_arabic" }]);
      expect(await details("audience", { ...AUDIENCE, language: "en" })).toEqual([{ field: "dialect", rule: "only_for_arabic" }]);
      expect(await details("voice", { ...VOICE, tones: ["warm"] })).toEqual([expect.objectContaining({ field: "tones" })]);
      expect(await details("voice", { ...VOICE, tones: ["warm", "calm", "bold", "direct"] })).toEqual([expect.objectContaining({ field: "tones" })]);
      expect(await details("channels", { items: [{ channel: "instagram", handle: "@a" }, { channel: "instagram", handle: "@b" }] })).toEqual([{ field: "items.1.channel", rule: "repeated" }]);
      expect(await details("rules", { neverSay: Array(11).fill("x"), competitors: null, difference: null })).toEqual([expect.objectContaining({ field: "neverSay" })]);
      expect(await t.prisma.workspaceBrief.count()).toBe(0);
    });
  });

  describe("who", () => {
    it("a member reads the brief and cannot change it; an admin edits; an outsider sees nothing", async () => {
      const a = await setUp();
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const other = await fx.account("owner-2@example.test", ["Test Business 9"]);

      expect((await member.browser.get(a.brief).expect(200)).body.data).toMatchObject({ canEdit: false, business: { category: "handmade" } });
      expect((await member.browser.put(`${a.brief}/business`, BUSINESS).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.post(`${a.brief}/products`, PRODUCT).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.post(`${a.brief}/draft`, { text: "We sell leather bags in Cairo." }).expect(403)).body.errorCode).toBe("forbidden");
      // A member opens only the workspaces they were given.
      await member.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/brief`).expect(404);

      expect((await accountAdmin.browser.put(`${a.brief}/audience`, AUDIENCE).expect(200)).body.data.canEdit).toBe(true);
      await other.browser.get(a.brief).expect(404);
      await other.browser.put(`${a.brief}/business`, BUSINESS).expect(404);
      await t.http().get(a.brief).expect(401);
    });

    it("with workspace_brief off the routes are closed; what was saved stays", async () => {
      const a = await setUp();
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await t.setFlag("workspace_brief", false);
      expect((await a.browser.get(a.brief).expect(403)).body.errorCode).toBe("brief_closed");
      expect((await a.browser.put(`${a.brief}/business`, BUSINESS).expect(403)).body.errorCode).toBe("brief_closed");
      expect((await a.browser.post(`${a.brief}/products`, PRODUCT).expect(403)).body.errorCode).toBe("brief_closed");
      expect((await a.browser.post(`${a.brief}/draft`, { text: "We sell leather bags in Cairo." }).expect(403)).body.errorCode).toBe("brief_closed");
      expect(await t.prisma.workspaceBrief.count()).toBe(1);
    });

    it("an account with no plan still reads and edits its brief", async () => {
      const a = await setUp();
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await fx.endPlan();
      await a.browser.get(a.brief).expect(200);
      await a.browser.put(`${a.brief}/audience`, AUDIENCE).expect(200);
    });
  });

  describe("the shortcut", () => {
    // The simulated model repeats the description, so a description that is JSON comes back as the model's answer.
    const answer = JSON.stringify({
      business: { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages", "the moon"] },
      products: [{ name: "Classic tote", description: "A large tote" }],
      audience: { who: "Gift buyers", language: "ar", dialect: "egyptian" },
      voice: { tones: ["warm", "loud"] },
    });

    it("drafts what it can within the brief's lists, saves nothing that is not whole, uses credits and is counted", async () => {
      const a = await setUp();
      await withCredits(a.accountId);
      const draft = (await a.browser.post(`${a.brief}/draft`, { text: answer }).expect(200)).body.data;
      expect(draft).toEqual({
        business: { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"] },
        products: [{ name: "Classic tote", description: "A large tote" }],
        audience: { who: "Gift buyers", language: "ar", dialect: "egyptian" },
        voice: { tones: ["warm"] },
        goals: null,
        rules: null,
        filled: [],
        credits: expect.any(Number),
      });
      expect(draft.credits).toBeGreaterThan(0);
      // No part came back with everything its form asks for: nothing is saved until the person completes one.
      expect(await t.prisma.workspaceBrief.count()).toBe(0);
      expect(await t.prisma.briefProduct.count()).toBe(0);
      expect(await t.prisma.aiCall.findFirstOrThrow()).toMatchObject({ action: "brief.draft", accountId: a.accountId, workspaceId: a.workspaceId, status: "complete" });
      expect((await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: a.accountId } })).monthly).toBe(100 - draft.credits);

      // Nothing usable: refused, still charged, and counted apart.
      expect((await a.browser.post(`${a.brief}/draft`, { text: "We sell leather bags in Cairo to gift buyers." }).expect(422)).body.errorCode).toBe("brief_draft_failed");
      expect((await a.browser.post(`${a.brief}/draft`, { text: "Too short" }).expect(400)).body.details).toEqual([{ field: "text", rule: "minLength" }]);
      expect((await a.browser.post(`${a.brief}/draft`, { text: "We sell leather bags in Cairo. +unavailable" }).expect(422)).body.errorCode).toBe("brief_draft_failed");

      const numbers = (await admin.get("/v1/admin/brief-numbers").expect(200)).body.data;
      expect(numbers).toMatchObject({ draftsUsed: 1, draftsFailed: 2, days: 30 });
    });

    it("fills the brief with what came back whole, only where it is still empty, and leaves the rest as a draft", async () => {
      const a = await setUp();
      await withCredits(a.accountId);
      const whole = JSON.stringify({
        business: { name: "Luna Leather", offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" },
        products: [
          { name: "Classic tote", description: "A large tote", difference: "Stitched by hand", priceRange: "EGP 2,000 to 3,000" },
          { name: "Card holder", description: "A slim holder" },
        ],
        audience: { who: "Gift buyers", why: "A gift that lasts", language: "ar" },
        voice: { tones: ["warm", "premium"], emoji: "few", wordsToUse: ["handmade"] },
        goals: { mainGoal: "sales" },
        rules: { neverSay: ["cheap"] },
      });
      const answer = (await a.browser.post(`${a.brief}/draft`, { text: whole }).expect(200)).body.data;
      // Arabic content with no dialect is not whole: the audience waits as a draft, with the product that says too little.
      expect(answer).toEqual({
        business: null,
        products: [{ name: "Card holder", description: "A slim holder" }],
        audience: { who: "Gift buyers", why: "A gift that lasts", language: "ar" },
        voice: null,
        goals: null,
        rules: null,
        filled: ["business", "voice", "goals", "rules", "products"],
        credits: expect.any(Number),
      });
      const brief = (await a.browser.get(a.brief).expect(200)).body.data;
      expect(brief).toMatchObject({
        business: { name: "Luna Leather", offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo", sendTo: null },
        audience: null,
        voice: { tones: ["warm", "premium"], wordsToUse: ["handmade"], wordsToAvoid: [], emoji: "few", sample: null },
        goals: { mainGoal: "sales", seasons: [], ownDates: null },
        rules: { neverSay: ["cheap"], competitors: null, difference: null },
        products: [{ name: "Classic tote", description: "A large tote", difference: "Stitched by hand", priceRange: "EGP 2,000 to 3,000", link: null, isKey: false }],
        brandName: "Luna Leather",
        done: { business: true, products: true, audience: false, voice: true, goals: true, rules: true },
        ready: false,
      });

      // The person completes the audience: the brief is ready, as if every part had been typed.
      await a.browser.put(`${a.brief}/audience`, { who: "Gift buyers", why: "A gift that lasts", language: "ar", dialect: "egyptian" }).expect(200);
      expect((await a.browser.get(a.brief).expect(200)).body.data.ready).toBe(true);

      // Asked again: what is saved is never replaced, and comes back as a draft to look at instead.
      await a.browser.put(`${a.brief}/goals`, { mainGoal: "awareness", seasons: [], ownDates: null }).expect(200);
      const again = (await a.browser.post(`${a.brief}/draft`, { text: whole }).expect(200)).body.data;
      expect(again.filled).toEqual([]);
      expect(again.goals).toEqual({ mainGoal: "sales" });
      expect(again.products).toHaveLength(2);
      const after = (await a.browser.get(a.brief).expect(200)).body.data;
      expect(after.goals.mainGoal).toBe("awareness");
      expect(after.products).toHaveLength(1);

      // Fill again, which the person confirmed: a whole section takes the place of the saved one,
      // keeping the business's own dates, and the products stay as they are.
      await a.browser.put(`${a.brief}/goals`, { mainGoal: "awareness", seasons: [], ownDates: "Our birthday sale in May" }).expect(200);
      expect((await a.browser.post(`${a.brief}/draft`, { text: whole, replace: "yes" }).expect(400)).body.errorCode).toBe("validation_failed");
      const replaced = (await a.browser.post(`${a.brief}/draft`, { text: whole, replace: true }).expect(200)).body.data;
      expect(replaced.filled).toEqual(expect.arrayContaining(["goals"]));
      expect(replaced.filled).not.toContain("products");
      expect(replaced.goals).toBeNull();
      const last = (await a.browser.get(a.brief).expect(200)).body.data;
      expect(last.goals).toMatchObject({ mainGoal: "sales", ownDates: "Our birthday sale in May" });
      expect(last.products).toHaveLength(1);
    });

    it("is refused without credits, and says so when AI is off", async () => {
      const a = await setUp();
      await withCredits(a.accountId, 0);
      expect((await a.browser.post(`${a.brief}/draft`, { text: answer }).expect(403)).body.errorCode).toBe("credits_exhausted");

      // No daily cap set: AI actions are refused, and the brief says the shortcut is unavailable.
      await t.prisma.aiSetting.updateMany({ data: { dailyCapMicroUsd: null } });
      expect((await a.browser.get(a.brief).expect(200)).body.data.draft).toBe("unavailable");
      expect((await a.browser.post(`${a.brief}/draft`, { text: answer }).expect(503)).body.errorCode).toBe("ai_unavailable");
    });
  });

  describe("staff", () => {
    it("an admin reads how many workspaces are prepared; an editor does not", async () => {
      const a = await setUp();
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await a.browser.put(`${a.brief}/audience`, AUDIENCE).expect(200);
      await a.browser.put(`${a.brief}/voice`, VOICE).expect(200);
      await a.browser.post(`${a.brief}/products`, PRODUCT).expect(201);
      await a.browser.put(`/v1/workspaces/${a.workspaces[1]!.id}/brief/business`, BUSINESS).expect(200);
      await fx.account("owner-2@example.test", ["Test Business 9"]);

      expect((await admin.get("/v1/admin/brief-numbers").expect(200)).body.data).toEqual({ workspaces: 3, started: 2, prepared: 1, draftsUsed: 0, draftsFailed: 0, days: 30 });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/brief-numbers").expect(403);
    });
  });

  describe("the brief's life", () => {
    it("is deleted with its workspace, and stays without the person who last changed it", async () => {
      const a = await setUp();
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      await accountAdmin.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await accountAdmin.browser.post(`${a.brief}/products`, PRODUCT).expect(201);

      await t.prisma.user.delete({ where: { id: accountAdmin.userId } });
      expect(await t.prisma.workspaceBrief.findUniqueOrThrow({ where: { workspaceId: a.workspaceId } })).toMatchObject({ updatedById: null });

      await t.prisma.workspace.delete({ where: { id: a.workspaceId } });
      expect(await t.prisma.workspaceBrief.count()).toBe(0);
      expect(await t.prisma.briefProduct.count()).toBe(0);
    });

    it("logs ids and the section only: never the brief's text", async () => {
      const a = await setUp();
      logs.length = 0;
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await a.browser.post(`${a.brief}/products`, PRODUCT).expect(201);
      const text = logs.join("\n");
      expect(text).toContain("brief.section_saved");
      expect(text).not.toContain("leather");
      expect(text).not.toContain("Classic tote");
    });
  });
});

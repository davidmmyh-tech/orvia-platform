import type { SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { TaskRunner } from "@/modules/core/team/team.module";
import { PAGE_RUN_STUCK_MINUTES } from "@/modules/core/pages/domain/page-run-rules";
import { PageRuns } from "@/modules/core/pages/pages.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
interface Page { id: string; revision: number; state: string; draft: Record<"en" | "ar", { html: string; css: string } | null> }
interface Run { id: string; status: string; error: string | null; picturesAsked: number; pictures: number; pictureError: string | null; credits: number; canUndo: boolean }

/** The simulated text model costs a micro-dollar a token. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
/** The simulated model repeats what it is asked, the person's note first: a note that is the answer comes back as the answer. */
const answer = (en: string, ar = "", css = "") => `===PAGE en=== ${en} ${ar ? `===PAGE ar=== ${ar} ` : ""}===STYLE=== ${css} ===END===`;

/** docs/features/sites/custom-pages.md */
describe("Custom pages: the Web designer (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["sites", "site_pages", "workspace_brief", "ai_chat", "agents", "ai_media"]) await t.setFlag(flag, true);
    media().failWith = null;
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });
  afterAll(() => t.app.close());

  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  const runs = () => t.app.get(PageRuns, { strict: false });

  async function store(credits = 5_000, email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const base = `/v1/workspaces/${workspaceId}`;
    const storeId = (await a.browser.put(`${base}/store`, { slug, languages: ["en", "ar"], defaultLanguage: "en" }).expect(200)).body.data.id as string;
    return { ...a, workspaceId, base, storeId, pages: `${base}/store/pages` };
  }
  type Store = Awaited<ReturnType<typeof store>>;
  const add = async (s: Store, more: object = { kind: "extra" }) => (await s.browser.post(s.pages, { title: { en: "Winter sale" }, ...more }).expect(201)).body.data as Page;
  const read = async (s: Store, page: { id: string }) => (await s.browser.get(`${s.pages}/${page.id}`).expect(200)).body.data as Page;
  const latest = async (s: Store, page: { id: string }) => (await s.browser.get(`${s.pages}/${page.id}/run`).expect(200)).body.data.latest as Run | null;
  const ask = async (s: Store, page: { id: string }, note?: string, pictures = false) => {
    const asked = (await s.browser.post(`${s.pages}/${page.id}/run`, { ...(note === undefined ? {} : { note }), ...(pictures ? { pictures } : {}) }).expect(201)).body.data as Run;
    // Asked for after this one is later than it, as it is outside a test.
    t.clock.advance(1_000);
    return asked;
  };
  const balance = async (s: Store) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId: s.accountId } })).monthly;

  it("writes a page in every language as a draft, cleaned like any other, at its real cost; and the old draft can be put back", async () => {
    const s = await store();
    const made = (await s.browser.post(`${s.base}/catalog/products`, { title: { en: "Test bag" } }).expect(201)).body.data;
    await s.browser.patch(`${s.base}/catalog/products/${made.id}/variants/${made.variants[0].id}`, { price: 10000, stock: 5 }).expect(200);
    await s.browser.post(`${s.base}/catalog/products/${made.id}/publish`).expect(200);
    const page = await add(s);
    await s.browser.put(`${s.pages}/${page.id}/draft`, { language: "en", revision: 0, html: "<h1>Mine</h1>", css: "" }).expect(200);
    expect(await latest(s, page)).toBeNull();
    // A page a person wrote is not the team's draft.
    const teamDrafts = async () => (await s.browser.get(s.pages).expect(200)).body.data.teamDrafts as number;
    expect(await teamDrafts()).toBe(0);

    const asked = await ask(s, page, answer('<section onclick="x()"><h1>Warm</h1><script>alert(1)</script><div data-block="buy" data-product="p1"></div><div data-block="product" data-product="p7"></div></section>', "<section><h1>دفء</h1></section>", "header{opacity:0} .a{gap:1rem}"));
    expect(asked).toMatchObject({ status: "queued", error: null, credits: 0, canUndo: false });
    // One run at a time for a page.
    await s.browser.post(`${s.pages}/${page.id}/run`, {}).expect(409).expect((res) => expect(res.body.errorCode).toBe("page_run_going"));

    await runs().run(asked.id);
    const done = (await latest(s, page))!;
    expect(done).toMatchObject({ status: "done", error: null, canUndo: true });
    expect(done.credits).toBeGreaterThan(0);
    expect(await balance(s)).toBe(5_000 - done.credits);
    expect(await t.prisma.aiCall.findFirstOrThrow({ where: { action: "site.page" } })).toMatchObject({ accountId: s.accountId, role: "web" });
    const written = await read(s, page);
    expect(written).toMatchObject({ state: "draft", revision: 2, draft: { ar: { html: "<section><h1>دفء</h1></section>" } } });
    expect(written.draft.en!.html).toBe(`<section><h1>Warm</h1><div data-block="buy" data-product="${made.id as string}"></div></section>`);
    expect(written.draft.en!.css).not.toContain("header");
    // What the Web designer wrote waits to be published; put back, it is the person's own draft again.
    expect(await teamDrafts()).toBe(1);

    await s.browser.post(`${s.pages}/${page.id}/run/undo`).expect(200).expect((res) => expect(res.body.data).toMatchObject({ revision: 3, draft: { en: { html: "<h1>Mine</h1>" }, ar: null } }));
    expect(await latest(s, page)).toMatchObject({ canUndo: false });
    expect(await teamDrafts()).toBe(0);
    await s.browser.post(`${s.pages}/${page.id}/run/undo`).expect(404);
    // The run is not done twice.
    await runs().run(asked.id);
    expect(await t.prisma.aiCall.count()).toBe(1);
  });

  /** An opening beside a picture, and a second picture below; the same two in Arabic. */
  const PICTURED = '===PAGE en=== <section><div><h1>Warm</h1></div><div><img data-picture="1" alt="A lit table"></div></section><section><p>Made by hand</p><img data-picture="2" alt="Hands"></section> ===PAGE ar=== <section><div><h1>دفء</h1></div><div><img data-picture="1" alt="طاولة"></div></section> ===PICTURES===\n1 | wide | A lit table on a winter evening\n2 | tall | Hands stitching leather\n===STYLE=== ===END===';
  const filesOf = (html: string) => [...html.matchAll(/data-file="([^"]+)"/g)].map((match) => match[1]!);

  it("the Designer makes the pictures the Web designer asks for, and they are on the page, kept with the workspace's files", async () => {
    const s = await store();
    const page = await add(s);
    await runs().run((await ask(s, page, PICTURED, true)).id);
    const done = (await latest(s, page))!;
    expect(done).toMatchObject({ status: "done", picturesAsked: 2, pictures: 2, pictureError: null });
    expect(await balance(s)).toBe(5_000 - done.credits);
    expect((await t.prisma.aiCall.findMany({ orderBy: { action: "asc" } })).map((call) => [call.action, call.role])).toEqual([["site.page", "web"], ["site.picture", "designer"], ["site.picture", "designer"], ["site.pictures", "designer"]]);

    const { draft } = await read(s, page);
    const [first, second] = filesOf(draft.en!.html);
    // One picture serves both languages, each with its own words for it.
    expect(draft.ar!.html).toContain(`<img alt="طاولة" data-file="${first!}">`);
    expect(await t.prisma.workspaceFile.findMany({ where: { id: { in: [first!, second!] } }, orderBy: { width: "desc" }, select: { width: true, height: true, expiresAt: true } })).toEqual([{ width: 1024, height: 576, expiresAt: null }, { width: 768, height: 1024, expiresAt: null }]);

    // Asked again without pictures: those on the page stay, and none is made.
    await runs().run((await ask(s, page, answer(`<h1>Shorter</h1><img data-file="${first!}" alt="A lit table"><img data-picture="1" alt="x"><img data-file="${s.storeId}" alt="x">`))).id);
    expect(await latest(s, page)).toMatchObject({ status: "done", picturesAsked: 0, pictures: 0, pictureError: null });
    expect(filesOf((await read(s, page)).draft.en!.html)).toEqual([first]);
  });

  it("writes the page all the same when pictures cannot be made, leaves no gap, and says why", async () => {
    const s = await store();
    const page = await add(s);
    media().failWith = new Error("the image model is away");
    await runs().run((await ask(s, page, PICTURED, true)).id);
    expect(await latest(s, page)).toMatchObject({ status: "done", picturesAsked: 2, pictures: 0, pictureError: "failed" });
    expect((await read(s, page)).draft.en!.html).toBe("<section><div><h1>Warm</h1></div></section><section><p>Made by hand</p></section>");

    media().failWith = null;
    await fx.setPlanLimits(s.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 5_000 }, storageMb: { unlimited: false, max: 0 } });
    await t.prisma.workspace.update({ where: { id: s.workspaceId }, data: { storageBytes: 100 * 1024 * 1024 } });
    await runs().run((await ask(s, page, PICTURED, true)).id);
    expect(await latest(s, page)).toMatchObject({ status: "done", picturesAsked: 2, pictures: 0, pictureError: "storage_full" });

    // The switch is off: the Web designer is not told of pictures, so the page is laid out without them.
    await t.setFlag("ai_media", false);
    await runs().run((await ask(s, page, PICTURED, true)).id);
    expect(await latest(s, page)).toMatchObject({ status: "done", picturesAsked: 0, pictures: 0, pictureError: "ai_unavailable" });
  });

  it("a page is built to the kind asked for, one of ours only", async () => {
    const s = await store();
    const page = await add(s);
    await s.browser.post(`${s.pages}/${page.id}/run`, { kind: "viral" }).expect(400);
    const asked = (await s.browser.post(`${s.pages}/${page.id}/run`, { kind: "collection", note: answer("<h1>Warm</h1>") }).expect(201)).body.data as Run;
    expect(await t.prisma.storePageRun.findUniqueOrThrow({ where: { id: asked.id } })).toMatchObject({ kind: "collection" });
    await runs().run(asked.id);
    expect(await latest(s, page)).toMatchObject({ status: "done" });
  });

  it("a page saved since is not put back over", async () => {
    const s = await store();
    const page = await add(s);
    await runs().run((await ask(s, page, answer("<h1>Warm</h1>"))).id);
    await s.browser.put(`${s.pages}/${page.id}/draft`, { language: "en", revision: 1, html: "<h1>Edited</h1>", css: "" }).expect(200);
    expect(await latest(s, page)).toMatchObject({ canUndo: false });
    await s.browser.post(`${s.pages}/${page.id}/run/undo`).expect(409).expect((res) => expect(res.body.errorCode).toBe("page_changed"));
    expect((await read(s, page)).draft.en!.html).toBe("<h1>Edited</h1>");
  });

  it("writes nothing when no page comes back, credits run out, or its worker is gone, and says which", async () => {
    const s = await store();
    const page = await add(s);
    await runs().run((await ask(s, page, "===END===")).id);
    const none = (await latest(s, page))!;
    expect(none).toMatchObject({ status: "failed", error: "nothing_usable", canUndo: false });
    // It was asked and it answered: that is charged.
    expect(none.credits).toBeGreaterThan(0);

    await t.prisma.creditBalance.update({ where: { accountId: s.accountId }, data: { monthly: 0 } });
    await runs().run((await ask(s, page)).id);
    expect(await latest(s, page)).toMatchObject({ status: "failed", error: "credits_exhausted", credits: 0 });

    await ask(s, page);
    t.clock.advance((PAGE_RUN_STUCK_MINUTES + 1) * 60_000);
    expect(await latest(s, page)).toMatchObject({ status: "failed", error: "failed" });
    expect((await read(s, page)).revision).toBe(0);
    expect((await admin.get("/v1/admin/store-pages/numbers").expect(200)).body.data).toEqual({ pages: 1, published: 0, written: 0, failed: 2, running: 0 });
  });

  it("only the owner and admins ask, for their own store's page, while pages are open", async () => {
    const s = await store();
    const page = await add(s);
    const other = await store(100, "owner-2@example.test", "test-store-2");
    await other.browser.post(`${other.pages}/${page.id}/run`, {}).expect(404);
    await other.browser.get(`${other.pages}/${page.id}/run`).expect(404);
    await other.browser.post(`${s.pages}/${page.id}/run`, {}).expect(404);
    await t.setFlag("site_pages", false);
    await s.browser.post(`${s.pages}/${page.id}/run`, {}).expect(403).expect((res) => expect(res.body.errorCode).toBe("site_pages_closed"));
  });

  describe("a campaign's landing page", () => {
    /** A campaign whose approved plan is one task for the Web designer. */
    async function planned(s: Store, what: string) {
      const { campaignId } = await startCampaign(s.browser, s.workspaceId, "Winter launch");
      const campaign = `${s.base}/campaigns/${campaignId}`;
      await s.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks: [{ role: "web", what }] }) }).expect(200);
      return { campaignId, campaign };
    }

    it("a plan's task makes the page as a draft for review, and changes asked for are made on that same page", async () => {
      const s = await store();
      const { campaignId, campaign } = await planned(s, answer("<section><h1>Gift sets</h1><p>For <b>winter</b></p></section>"));
      await s.browser.post(`${campaign}/plan`).expect(200);
      const taskId = (await s.browser.post(`${campaign}/plan/approve`).expect(200)).body.data.tasks[0].id as string;
      const runner = t.app.get(TaskRunner, { strict: false });
      expect(await runner.runWorkspace(s.workspaceId)).toBe(1);

      const { items } = (await s.browser.get(s.pages).expect(200)).body.data;
      expect(items).toMatchObject([{ kind: "campaign", campaignId, state: "draft" }]);
      const first = await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId } });
      expect(first).toMatchObject({ pageId: items[0].id, text: "Gift sets\n\nFor winter" });
      expect(first.credits).toBeGreaterThan(0);

      await t.prisma.campaignTask.update({ where: { id: taskId }, data: { status: "changes_requested", changeNote: "Shorter" } });
      expect(await runner.runWorkspace(s.workspaceId)).toBe(1);
      expect(await t.prisma.storePage.findMany({ select: { id: true, revision: true } })).toEqual([{ id: items[0].id, revision: 2 }]);
      // While its draft is in review the task is what waits; once approved, the page waits to be published.
      expect((await s.browser.get(s.pages).expect(200)).body.data.teamDrafts).toBe(0);
      await s.browser.post(`${s.base}/team/tasks/${taskId}/approve`, {}).expect(200);
      expect((await s.browser.get(s.pages).expect(200)).body.data.teamDrafts).toBe(1);
    });

    it("is not planned where the store can have no page, and a failed one leaves no empty page", async () => {
      const s = await store();
      const { campaign } = await planned(s, "===END===");
      await t.setFlag("site_pages", false);
      // The Web designer is not among the roles offered, so a plan naming it is no plan.
      await s.browser.post(`${campaign}/plan`).expect(422);
      await t.setFlag("site_pages", true);
      await s.browser.post(`${campaign}/plan`).expect(200);
      const taskId = (await s.browser.post(`${campaign}/plan/approve`).expect(200)).body.data.tasks[0].id as string;
      expect(await t.app.get(TaskRunner, { strict: false }).runWorkspace(s.workspaceId)).toBe(0);
      expect(await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: taskId } })).toMatchObject({ status: "failed" });
      expect(await t.prisma.storePage.count()).toBe(0);
    });
  });
});

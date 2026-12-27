import sharp from "sharp";
import { getQueueToken } from "@nestjs/bullmq";
import { defaultSettings, essential, premiere, showcase } from "@orvistra/templates";
import type { Queue } from "bullmq";
import type { SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { PICTURE_WORDS_RULE } from "@/modules/core/ai/ai.module";
import { FILL_SITE_QUEUE, FILL_STUCK_MINUTES } from "@/modules/core/sites/domain/site-fill-rules";
import { SiteFills } from "@/modules/core/sites/sites.module";
import { TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** The simulated text model costs a micro-dollar a token. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const FACTS = { slug: "test-store-1", languages: ["en", "ar"], defaultLanguage: "en" };
/**
 * The simulated model repeats what it is asked, and the person's note comes first in that: a
 * note that is the answer in JSON comes back as the model's answer.
 */
const answer = (texts: object) => JSON.stringify(texts);
const DEFAULTS = defaultSettings(essential);

/** docs/features/sites/fill.md */
describe("Stores: the fill action (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["sites", "brand_assets", "workspace_brief", "ai_chat", "agents", "ai_media"]) await t.setFlag(flag, true);
    media().failWith = null;
    media().requests.length = 0;
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    await queue().drain();
  });
  afterAll(() => t.app.close());

  const fills = () => t.app.get(SiteFills, { strict: false });
  const media = () => t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
  /** The worker's part. The clock moves on first: a run asked for after this one is later than it, as it is outside a test. */
  const runFill = async (fillId: string) => {
    t.clock.advance(1_000);
    await fills().run(fillId);
  };
  const queue = () => t.app.get<Queue>(getQueueToken(FILL_SITE_QUEUE), { strict: false });
  const queued = async () => (await queue().getJobs(["waiting", "delayed", "prioritized"])).map((job) => job.data.fillId as string);
  const body = (over: object = {}) => ({ template: "essential", version: essential.version, ...over });

  /** A workspace with a complete brief, `credits` to spend and a store with an address. */
  async function store(credits = 5_000, email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const base = `/v1/workspaces/${workspaceId}`;
    const saved = (await a.browser.put(`${base}/store`, { ...FACTS, slug }).expect(200)).body.data;
    return { ...a, workspaceId, base, fill: `${base}/store/site/fill`, storeId: saved.id as string };
  }
  const latest = async (s: { browser: Browser; fill: string }) => (await s.browser.get(s.fill).expect(200)).body.data.latest as { id: string; status: string; error: string | null; proposal: string | null; filled: number; pictures: number; picturesAsked: number; pictureError: string | null; credits: number; group: string | null } | null;
  const settings = async (s: { browser: Browser; base: string }) => (await s.browser.get(`${s.base}/store/site`).expect(200)).body.data.settings as typeof DEFAULTS;
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  /** docs/features/sites/templates.md: a second template needs no change to the fill action. */
  it("writes the template the store has, whichever it is: its texts and the choices its notes leave to the Web designer", async () => {
    const s = await store();
    await s.browser.put(`${s.base}/store/site/templates/current`, { template: "showcase" }).expect(200);
    // A 3D model is the merchant's to choose: never written, whatever the answer says.
    const note = answer({ "home.hero.title": { en: "Bags for every day", ar: "شنط لكل يوم" }, "home.hero.turn": false, "home.hero.model": "00000000-0000-4000-8000-00000000abcd", "home.closing.title": { en: "Not in this template" } });
    const asked = (await s.browser.post(s.fill, body({ template: showcase.key, version: showcase.version, note })).expect(201)).body.data;
    await runFill(asked.id);
    expect(await latest(s)).toMatchObject({ status: "done", filled: 2, error: null });
    expect(await settings(s)).toMatchObject({ home: { hero: { title: { en: "Bags for every day", ar: "شنط لكل يوم" }, turn: false, model: null } } });
  });

  it("writes the site's texts from one run, in the store's languages, charged at what it took", async () => {
    const s = await store();
    expect(await latest(s)).toBeNull();
    const note = answer({
      "home.hero.title": { en: "Bags that last", ar: "حقائب تدوم" },
      "about.text": { en: "We stitch every bag by hand in Cairo." },
      "home.highlights.items": [{ title: { en: "Stitched by hand", ar: "خياطة يدوية" }, text: { en: "Every seam.", ar: "كل درزة." } }],
      // Never the action's to write, whatever the answer says.
      "site.policies.returns": { en: "Thirty days, no questions." },
      // The look is the Web designer's to work out from the brand kit (fill.md, decided 2026-12-22).
      "theme.colors.main": "#000000",
    });
    const asked = (await s.browser.post(s.fill, body({ note })).expect(201)).body.data;
    expect(asked).toMatchObject({ status: "queued", group: null, error: null, filled: 0, pictures: 0, picturesAsked: 0, pictureError: null, credits: 0 });
    expect(await queued()).toEqual([asked.id]);
    // Nothing is written by the asking.
    expect((await settings(s)).home.hero.title).toEqual(DEFAULTS.home.hero.title);

    await runFill(asked.id);
    const done = (await latest(s))!;
    expect(done).toMatchObject({ id: asked.id, status: "done", error: null, filled: 4 });
    expect(done.credits).toBeGreaterThan(0);
    expect(await balance(s.accountId)).toBe(5_000 - done.credits);

    const after = await settings(s);
    expect(after.home.hero.title).toEqual({ en: "Bags that last", ar: "حقائب تدوم" });
    // A language the answer left out keeps what it had.
    expect(after.about.text).toEqual({ en: "We stitch every bag by hand in Cairo.", ar: DEFAULTS.about.text.ar });
    expect(after.home.highlights.items).toEqual([{ title: { en: "Stitched by hand", ar: "خياطة يدوية" }, text: { en: "Every seam.", ar: "كل درزة." } }]);
    expect(after.site.policies.returns).toEqual({ en: "", ar: "" });
    expect(after.theme.colors.main).toBe("#000000");
    // Saved as the person who asked, the way the editor saves.
    expect(await t.prisma.storeTemplateSettings.findFirstOrThrow()).toMatchObject({ storeId: s.storeId, updatedById: s.owner.id });
    // The model was given the brief and the template's notes, and its call is on record under the action's name.
    expect(await t.prisma.aiCall.findFirstOrThrow({ where: { action: "site.fill" } })).toMatchObject({ accountId: s.accountId, role: "web" });
    // No picture was asked for: the Designer was not called and nothing was drawn.
    expect(await t.prisma.aiCall.count()).toBe(1);
    expect(media().requests).toHaveLength(0);
    // The run is not done twice.
    await runFill(asked.id);
    expect(await t.prisma.aiCall.count({ where: { action: "site.fill" } })).toBe(1);
  });

  it("writes one group again with a note, and nothing outside it", async () => {
    const s = await store();
    await s.browser.patch(`${s.base}/store/site`, body({ changes: { "home.hero.title": { en: "Old title", ar: "" }, "about.title": { en: "Who we are", ar: "" } } })).expect(200);
    const note = answer({ "home.hero.title": { en: "A warmer title" }, "about.title": { en: "Not this group's" } });
    const asked = (await s.browser.post(s.fill, body({ group: "hero", note })).expect(201)).body.data;
    expect(asked.group).toBe("hero");
    await runFill(asked.id);
    expect(await latest(s)).toMatchObject({ status: "done", filled: 1, group: "hero" });
    const after = await settings(s);
    expect(after.home.hero.title).toEqual({ en: "A warmer title", ar: "" });
    expect(after.about.title).toEqual({ en: "Who we are", ar: "" });
  });

  it("has the Web designer choose which sections show, how the opening is laid out, and the look its notes leave to it", async () => {
    const s = await store();
    const note = answer({ "home.story.show": false, "home.closing.show": "yes", "home.hero.layout": "centered", "theme.corners": "round", "header.showName": false });
    const asked = (await s.browser.post(s.fill, body({ note })).expect(201)).body.data;
    await runFill(asked.id);
    expect(await latest(s)).toMatchObject({ status: "done", filled: 4 });
    const after = await settings(s);
    expect(after.home.story.show).toBe(false);
    expect(after.home.hero.layout).toBe("centered");
    // The corners and the name beside the logo are the designer's to choose too (fill.md, templates' notes).
    expect(after.theme.corners).toBe("round");
    expect(after.header.showName).toBe(false);
    // Not a switch's value: it stays as it was.
    expect(after.home.closing.show).toBe(DEFAULTS.home.closing.show);
  });

  it("has the Designer make a picture for each empty place at the same time, kept in the workspace's files", async () => {
    const s = await store();
    const own = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 10, g: 120, b: 200 } } }).png().toBuffer(), name: "story.png" }).expect(201)).body.data.id as string;
    await s.browser.patch(`${s.base}/store/site`, body({ changes: { "home.story.picture": own } })).expect(200);

    const asked = (await s.browser.post(s.fill, body({ pictures: true, note: answer({ "home.hero.title": { en: "Bags that last" } }) })).expect(201)).body.data;
    await runFill(asked.id);
    const done = (await latest(s))!;
    // The merchant's own photo is not replaced: two places were empty.
    expect(done).toMatchObject({ status: "done", error: null, filled: 1, picturesAsked: 2, pictures: 2, pictureError: null });
    const after = await settings(s);
    expect(after.home.story.picture).toBe(own);
    const made = [after.home.hero.picture, after.about.picture] as unknown as string[];
    expect(new Set([...made, own]).size).toBe(3);
    // Each is a picture of this workspace, in its place's shape, made by the Designer and listed in the files.
    expect(media().requests.map((request) => [request.width, request.height])).toEqual([[1024, 768], [1024, 768]]);
    expect(media().requests.every((request) => request.prompt!.endsWith(PICTURE_WORDS_RULE))).toBe(true);
    const files = await t.prisma.workspaceFile.findMany({ where: { id: { in: made } } });
    expect(files.map((file) => file.workspaceId)).toEqual([s.workspaceId, s.workspaceId]);
    // On the store they are kept, not deleted with what nobody saved.
    expect(await t.prisma.workspaceFile.count({ where: { id: { in: made }, expiresAt: null } })).toBe(made.length);
    expect((await s.browser.get(`${s.base}/store/site`).expect(200)).body.data.pictures).toMatchObject({ [made[0]!]: { width: 1024, height: 768 } });
    // Three roles' calls on record: the Web designer's draft, the Designer's descriptions, and its two pictures.
    expect((await t.prisma.aiCall.findMany({ orderBy: { action: "asc" } })).map((call) => [call.action, call.role])).toEqual([["site.fill", "web"], ["site.picture", "designer"], ["site.picture", "designer"], ["site.pictures", "designer"]]);
    // What it took is the sum of all of it, and staff see it under each role as work on sites.
    expect(await balance(s.accountId)).toBe(5_000 - done.credits);
    const byRole = (await admin.get("/v1/admin/team-tasks").expect(200)).body.data.byRole as Array<{ role: string; calls: number; credits: number; siteCredits: number; taskCredits: number }>;
    const of = (role: string) => byRole.find((row) => row.role === role)!;
    expect(of("web")).toMatchObject({ calls: 1, taskCredits: 0 });
    expect(of("designer")).toMatchObject({ calls: 3, taskCredits: 0 });
    expect(of("web").siteCredits + of("designer").siteCredits).toBe(done.credits);
    expect(of("web").credits).toBe(of("web").siteCredits);

    // One group again with its picture: the picture there is replaced, and no other.
    const again = (await s.browser.post(s.fill, body({ group: "story", pictures: true })).expect(201)).body.data;
    await runFill(again.id);
    expect(await latest(s)).toMatchObject({ status: "done", picturesAsked: 1, pictures: 1, error: "nothing_usable", filled: 0 });
    const last = await settings(s);
    expect(last.home.story.picture).not.toBe(own);
    expect(last.home.hero.picture).toBe(made[0]);
  });

  it("has the Videographer make the films the template is drawn around, from the photos of the store's own product (fill.md, \"The film\")", async () => {
    const s = await store();
    await t.setFlag("ai_video", true);
    await t.setFlag("agents", true);
    await s.browser.put(`${s.base}/store/site/templates/current`, { template: "premiere" }).expect(200);
    const ask = async (over: object = {}) => {
      const asked = (await s.browser.post(s.fill, body({ template: premiere.key, version: premiere.version, videos: true, note: answer({ "home.hero.title": { en: "A lantern" } }), ...over })).expect(201)).body.data;
      await runFill(asked.id);
      return (await latest(s)) as unknown as { status: string; error: string | null; videos: Array<{ path: string; taskId: string }>; videoError: string | null; filled: number };
    };
    // Nothing to make one from: said, never made up, and the texts are written all the same.
    expect(await ask()).toMatchObject({ status: "done", filled: 1, videos: [], videoError: "photo_missing" });

    const photo = async (r: number) => (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await sharp({ create: { width: 800, height: 800, channels: 3, background: { r, g: 120, b: 200 } } }).png().toBuffer(), name: `lantern-${String(r)}.png` }).expect(201)).body.data.id as string;
    const photos = [await photo(10), await photo(60)];
    // No product shown yet: the person picks photos of it, and the films are made from those.
    const cost = async (query = "") => (await s.browser.get(`${s.fill}/cost${query}`).expect(200)).body.data as { videos: number | null; photosMax: number; videoError: string | null };
    expect(await cost()).toMatchObject({ videos: null, videoError: "photo_missing" });
    expect((await cost()).photosMax).toBeGreaterThan(0);
    expect(await cost("?photos=1")).toMatchObject({ videos: expect.any(Number) as number, videoError: null });
    await s.browser.post(s.fill, body({ template: premiere.key, version: premiere.version, videos: true, videoPhotos: ["00000000-0000-4000-8000-000000000001"] })).expect(400);
    // No film wanted: the photo itself is what the opening shows.
    expect(await ask({ videos: false, videoPhotos: [photos[0]] })).toMatchObject({ status: "done", videos: [], videoError: null });
    expect((await settings(s)) as object).toMatchObject({ home: { hero: { picture: photos[0] }, film: { video: null } } });
    const picked = await ask({ videoPhotos: [photos[1]] });
    // A place that has a picture keeps it.
    expect((await settings(s)) as object).toMatchObject({ home: { hero: { picture: photos[0] } } });
    expect(picked.videos).toHaveLength(2);
    const made = await t.prisma.campaignTask.findMany({ where: { workspaceId: s.workspaceId, make: "video" } });
    expect((made[0]!.brief as { video: { scenes: Array<{ photos: string[] }> } }).video.scenes[0]!.photos).toEqual([photos[1]]);
    await t.prisma.campaignTask.deleteMany({ where: { workspaceId: s.workspaceId, make: "video" } });
    const now = t.clock.now();
    const product = (over: object, fileIds: string[]) =>
      t.prisma.product.create({ data: { storeId: s.storeId, title: { en: "Noor lantern", ar: "" }, slug: "noor", description: { en: "", ar: "" }, createdAt: now, updatedAt: now, pictures: { create: fileIds.map((fileId, position) => ({ fileId, position, alt: { en: "", ar: "" } })) }, ...over } });
    // One not published is not on the page: it is not what the film shows.
    await product({ slug: "hidden", featured: true }, [await photo(90)]);
    await product({ publishedAt: now }, photos);

    await t.setFlag("ai_video", false);
    expect(await ask()).toMatchObject({ videos: [], videoError: "ai_video_closed" });
    await t.setFlag("ai_video", true);

    expect((await cost()).videos).toBeGreaterThan(0);
    const done = await ask();
    expect(done).toMatchObject({ status: "done", videoError: null });
    // On their way, they cost nothing more.
    expect(await cost()).toMatchObject({ videos: 0, videoError: null });
    expect(done.videos.map((video) => video.path)).toEqual(["home.film.video", "home.film.phone"]);
    const tasks = await t.prisma.campaignTask.findMany({ where: { id: { in: done.videos.map((video) => video.taskId) } }, orderBy: { format: "asc" } });
    expect(tasks.map((task) => [task.role, task.make, task.status, task.askedById, task.format])).toEqual(expect.arrayContaining([["video", "video", "queued", s.owner.id, "wide"], ["video", "video", "queued", s.owner.id, "tall"]]));
    const wide = tasks.find((task) => task.format === "wide")!;
    const plan = premiere.notes["home.film.video"]!.video!;
    expect(wide.what).toBe(plan.note);
    expect((wide.brief as { video: object }).video).toMatchObject({ shape: "wide", scroll: true, scenes: plan.scenes.map((line) => ({ kind: "product", photos, line })) });
    // Not there until it is made.
    expect((await settings(s)) as object).toMatchObject({ home: { film: { video: null, phone: null } } });

    // Not asked for twice while the first are on their way, a group asked alone neither: the places still say theirs.
    expect(await ask()).toMatchObject({ videos: done.videos, videoError: null });
    expect(await ask({ group: "film" })).toMatchObject({ videos: done.videos });
    expect(await t.prisma.campaignTask.count({ where: { workspaceId: s.workspaceId, make: "video" } })).toBe(2);

    const plenty = () => t.prisma.creditBalance.updateMany({ data: { packs: 100_000 } });
    await plenty();
    // Made, on a draft store: approved by itself and in its place, each film in its own.
    await t.app.get(TaskRunner).runWorkspace(s.workspaceId);
    expect((await t.prisma.campaignTask.findMany({ where: { workspaceId: s.workspaceId, make: "video" } })).map((task) => [task.status, task.error])).toEqual([["approved", null], ["approved", null]]);
    const files = async () => new Map((await t.prisma.taskDraft.findMany({ where: { workspaceId: s.workspaceId }, orderBy: { version: "asc" } })).map((draft) => [draft.taskId, draft.fileId]));
    const first = await files();
    const [forWide, forPhone] = done.videos.map((video) => first.get(video.taskId));
    expect(forWide).toBeTruthy();
    expect((await settings(s)) as object).toMatchObject({ home: { film: { video: forWide, phone: forPhone } } });
    expect((await t.prisma.campaignTask.findMany({ where: { workspaceId: s.workspaceId, make: "video" } })).map((task) => [task.status, task.approvedAutomatically])).toEqual([["approved", true], ["approved", true]]);
    expect((await latest(s)) as object).toMatchObject({ videos: [] });

    // On a public store a film waits for a person, and the store shows what it did.
    await t.prisma.store.update({ where: { id: s.storeId }, data: { publishedAt: t.clock.now() } });
    await plenty();
    const again = await ask({ group: "film" });
    expect(again.videos).toHaveLength(2);
    await t.app.get(TaskRunner).runWorkspace(s.workspaceId);
    expect((await t.prisma.campaignTask.findMany({ where: { id: { in: again.videos.map((video) => video.taskId) } } })).map((task) => task.status)).toEqual(["in_review", "in_review"]);
    expect((await settings(s)) as object).toMatchObject({ home: { film: { video: forWide, phone: forPhone } } });
  });

  it("drafts again: everything written anew, the team's pictures drawn again and the person's own kept (fill.md, \"Draft again\")", async () => {
    const s = await store();
    const own = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await sharp({ create: { width: 800, height: 800, channels: 3, background: { r: 1, g: 120, b: 200 } } }).png().toBuffer(), name: "own.png" }).expect(201)).body.data.id as string;
    await s.browser.patch(`${s.base}/store/site`, { template: "essential", version: essential.version, changes: { "home.story.picture": own } });
    const ask = async (over: object) => {
      const asked = (await s.browser.post(s.fill, body({ pictures: true, ...over })).expect(201)).body.data;
      await runFill(asked.id);
      return latest(s);
    };
    await ask({ note: answer({ "home.hero.title": { en: "First words" } }) });
    const first = (await settings(s)).home;
    expect(first.hero.picture).not.toBeNull();

    const cost = (await s.browser.get(`${s.fill}/cost?fresh=true`).expect(200)).body.data as { picturePlaces: string[] };
    expect(cost.picturePlaces).toContain("home.hero.picture");
    // Without `fresh` every place is filled already.
    expect(((await s.browser.get(`${s.fill}/cost`).expect(200)).body.data as { picturePlaces: string[] }).picturePlaces).toEqual([]);

    expect(await ask({ fresh: true, note: answer({ "home.hero.title": { en: "Other words" } }) })).toMatchObject({ status: "done", template: "essential" });
    const second = (await settings(s)).home;
    expect(second.hero.title).toMatchObject({ en: "Other words" });
    expect(second.hero.picture).not.toBe(first.hero.picture);
    expect(cost.picturePlaces).not.toContain("home.story.picture");
    expect(second.story.picture).toBe(own);
  });

  it("says what a run would take before it is asked for, never less than it takes (fill.md, \"Cost\")", async () => {
    const s = await store();
    const cost = async (query = "") => (await s.browser.get(`${s.fill}/cost${query}`).expect(200)).body.data as { texts: number | null; pictures: number | null; videos: number | null; videoError: string | null };
    const before = await balance(s.accountId);
    const whole = await cost();
    expect(whole).toMatchObject({ videos: 0, videoError: null });
    expect(whole.texts).toBeGreaterThan(0);
    expect(whole.pictures).toBeGreaterThan(0);
    // One group asks for less, and one with no texts and no pictures for nothing.
    expect((await cost("?group=hero")).texts).toBeLessThan(whole.texts!);
    expect(await cost("?group=nothing")).toMatchObject({ texts: 0, pictures: 0, videos: 0 });
    expect(await balance(s.accountId)).toBe(before);

    const asked = (await s.browser.post(s.fill, body({ pictures: true, note: answer({ "home.hero.title": { en: "A title" } }) })).expect(201)).body.data;
    await runFill(asked.id);
    const took = ((await latest(s)) as unknown as { credits: number }).credits;
    expect(took).toBeGreaterThan(0);
    expect(took).toBeLessThanOrEqual(whole.texts! + whole.pictures!);

    // Pictures switched off: not known, never a number made up. A film with nothing to make it from says why.
    await t.setFlag("ai_media", false);
    expect(await cost("?group=hero")).toMatchObject({ pictures: null });
    await t.setFlag("ai_media", true);
    await t.setFlag("ai_video", true);
    await s.browser.put(`${s.base}/store/site/templates/current`, { template: "premiere" }).expect(200);
    expect(await cost()).toMatchObject({ videos: null, videoError: "photo_missing" });
  });

  it("keeps the texts when pictures cannot be made, and says why", async () => {
    const s = await store();
    await t.setFlag("ai_media", false);
    const off = (await s.browser.post(s.fill, body({ pictures: true, note: answer({ "home.hero.title": { en: "Bags that last" } }) })).expect(201)).body.data;
    await runFill(off.id);
    expect(await latest(s)).toMatchObject({ status: "done", filled: 1, picturesAsked: 3, pictures: 0, pictureError: "ai_media_closed" });
    expect((await settings(s)).home.hero.picture).toBeNull();

    // The image model fails: the same, and nothing is charged for a picture that was not made.
    await t.setFlag("ai_media", true);
    media().failWith = new Error("the image model is away");
    const failed = (await s.browser.post(s.fill, body({ group: "about", pictures: true })).expect(201)).body.data;
    await runFill(failed.id);
    expect(await latest(s)).toMatchObject({ status: "failed", error: "nothing_usable", picturesAsked: 1, pictures: 0, pictureError: "failed" });
    expect((await settings(s)).about.picture).toBeNull();

  });

  it("is asked by the owner and admins only, and read by anyone in the workspace", async () => {
    const s = await store();
    const member = await fx.member(s.accountId, [s.workspaceId]);
    const outsider = await fx.account("owner-2@example.test", ["Other Business"]);
    expect((await member.browser.post(s.fill, body()).expect(403)).body.errorCode).toBe("forbidden");
    await outsider.browser.post(s.fill, body()).expect(404);
    await outsider.browser.get(s.fill).expect(404);
    expect(await t.prisma.storeSiteFill.count()).toBe(0);
    await s.browser.post(s.fill, body()).expect(201);
    expect((await member.browser.get(s.fill).expect(200)).body.data.latest.status).toBe("queued");
  });

  it("refuses at the asking what could never write anything", async () => {
    const s = await store();
    // A group with nothing written from the brief or chosen by the designer, and one the template does not have.
    for (const group of ["policies", "no-such-group"]) {
      const refused = (await s.browser.post(s.fill, body({ group })).expect(400)).body;
      expect(refused.details).toEqual([{ field: "group", rule: "nothing_to_fill" }]);
    }
    expect((await s.browser.post(s.fill, body({ note: "x".repeat(1001) })).expect(400)).body.errorCode).toBe("validation_failed");
    expect((await s.browser.post(s.fill, body({ version: essential.version + 1 })).expect(409)).body.errorCode).toBe("site_out_of_date");
    expect((await s.browser.post(s.fill, body({ template: "another" })).expect(409)).body.errorCode).toBe("site_out_of_date");

    // A store with no address, and a brief that is not complete.
    const bare = await fx.account("owner-3@example.test", ["Test Business 3"]);
    const bareFill = `/v1/workspaces/${bare.workspaces[0]!.id}/store/site/fill`;
    expect((await bare.browser.post(bareFill, body()).expect(409)).body.errorCode).toBe("store_not_set_up");
    await bare.browser.put(`/v1/workspaces/${bare.workspaces[0]!.id}/store`, { ...FACTS, slug: "test-store-3" }).expect(200);
    expect((await bare.browser.post(bareFill, body()).expect(409)).body.errorCode).toBe("brief_incomplete");

    await t.setFlag("sites", false);
    expect((await s.browser.post(s.fill, body()).expect(403)).body.errorCode).toBe("sites_closed");
    expect((await s.browser.get(s.fill).expect(403)).body.errorCode).toBe("sites_closed");
    expect(await t.prisma.storeSiteFill.count()).toBe(0);
    expect(await queued()).toEqual([]);
  });

  it("runs one at a time per store", async () => {
    const s = await store();
    const first = (await s.browser.post(s.fill, body()).expect(201)).body.data;
    expect((await s.browser.post(s.fill, body({ group: "hero" })).expect(409)).body.errorCode).toBe("site_fill_running");
    // Another store is not held by it.
    const other = await store(5_000, "owner-2@example.test", "test-store-2");
    await other.browser.post(other.fill, body()).expect(201);
    await runFill(first.id);
    await s.browser.post(s.fill, body({ group: "hero" })).expect(201);
  });

  /** docs/features/sites/fill.md, "On a public store: a proposal" */
  describe("on a public store", () => {
    const publish = async (storeId: string) => {
      await writePolicies(t.prisma, storeId);
      await t.prisma.store.update({ where: { id: storeId }, data: { publishedAt: t.clock.now() } });
    };
    const propose = async (s: Awaited<ReturnType<typeof store>>, over: object) => {
      const asked = (await s.browser.post(s.fill, body(over)).expect(201)).body.data;
      await runFill(asked.id);
      return (await s.browser.get(s.fill).expect(200)).body.data.latest as { id: string; status: string; proposal: string | null; proposed: Record<string, unknown> | null; filled: number; pictures: number; credits: number };
    };
    const asStore = (storeId: string, path: string) => t.http().get(`/v1/storefront/store${path}`).set("x-orvistra-internal-key", "test-storefront-internal-key-current-not-real").set("x-orvistra-store-id", storeId);

    it("writes nothing: what the two roles made waits as a proposal, its pictures already there to look at", async () => {
      const s = await store();
      await s.browser.patch(`${s.base}/store/site`, body({ changes: { "home.hero.title": { en: "Live title", ar: "" } } })).expect(200);
      await publish(s.storeId);

      const made = await propose(s, { pictures: true, note: answer({ "home.hero.title": { en: "Proposed title" }, "home.story.show": false }) });
      expect(made).toMatchObject({ status: "done", proposal: "open", filled: 2, pictures: 3 });
      expect(made.credits).toBeGreaterThan(0);
      expect(made.proposed).toMatchObject({ "home.hero.title": { en: "Proposed title", ar: "" }, "home.story.show": false });
      const hero = made.proposed!["home.hero.picture"] as string;
      expect(Object.keys(made.proposed!).sort()).toEqual(["about.picture", "home.hero.picture", "home.hero.title", "home.story.picture", "home.story.show"]);

      // The store is as it was, for its editor and for its visitors.
      const site = (await s.browser.get(`${s.base}/store/site`).expect(200)).body.data;
      expect(site.settings.home.hero).toMatchObject({ title: { en: "Live title", ar: "" }, picture: null });
      expect(site.settings.home.story.show).toBe(DEFAULTS.home.story.show);
      expect((await asStore(s.storeId, "/site").expect(200)).body.data.settings.home.hero.title).toEqual({ en: "Live title", ar: "" });
      // A proposed picture can be looked at: it is listed with its size and served, though no setting names it yet.
      expect(site.pictures[hero]).toEqual({ width: 1024, height: 768 });
      await asStore(s.storeId, `/pictures/${hero}`).expect(200);

      // One proposal at a time, and a member decides nothing.
      expect((await s.browser.post(s.fill, body()).expect(409)).body.errorCode).toBe("site_proposal_open");
      const member = await fx.member(s.accountId, [s.workspaceId]);
      expect((await member.browser.post(`${s.fill}/${made.id}/approve`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.post(`${s.fill}/${made.id}/discard`).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.get(s.fill).expect(200)).body.data.latest.proposal).toBe("open");
    });

    it("approving applies everything in it, over an edit made since, and the store shows it", async () => {
      const s = await store();
      await publish(s.storeId);
      const made = await propose(s, { pictures: true, group: "hero", note: answer({ "home.hero.title": { en: "Proposed title" }, "home.hero.text": { en: "Proposed text." } }) });
      expect(made).toMatchObject({ proposal: "open", filled: 2, pictures: 1 });
      // Edited by hand after the proposal was made: the proposal wins on what it names, and nothing else is touched.
      await s.browser.patch(`${s.base}/store/site`, body({ changes: { "home.hero.title": { en: "Typed since", ar: "" }, "about.title": { en: "Typed too", ar: "" } } })).expect(200);

      const approved = (await s.browser.post(`${s.fill}/${made.id}/approve`).expect(200)).body.data;
      expect(approved).toMatchObject({ id: made.id, status: "done", proposal: "applied", proposed: null, filled: 2, pictures: 1 });
      const site = (await asStore(s.storeId, "/site").expect(200)).body.data;
      expect(site.settings.home.hero).toMatchObject({ title: { en: "Proposed title", ar: "" }, text: { en: "Proposed text.", ar: "" }, picture: made.proposed!["home.hero.picture"] });
      expect(site.settings.about.title).toEqual({ en: "Typed too", ar: "" });
      expect(await t.prisma.storeTemplateSettings.findFirstOrThrow()).toMatchObject({ updatedById: s.owner.id });
      // Its changes are not kept once it is decided, it is not applied twice, and another may be asked for.
      expect((await t.prisma.storeSiteFill.findUniqueOrThrow({ where: { id: made.id } })).changes).toBeNull();
      await s.browser.post(`${s.fill}/${made.id}/approve`).expect(404);
      await s.browser.post(`${s.fill}/${made.id}/discard`).expect(404);
      await s.browser.post(s.fill, body()).expect(201);
    });

    it("discarding leaves the store as it is; a picture deleted since is left out of what is approved", async () => {
      const s = await store();
      await publish(s.storeId);
      const first = await propose(s, { note: answer({ "home.hero.title": { en: "Never shown" } }) });
      const discarded = (await s.browser.post(`${s.fill}/${first.id}/discard`).expect(200)).body.data;
      expect(discarded).toMatchObject({ proposal: "discarded", proposed: null });
      expect((await settings(s)).home.hero.title).toEqual(DEFAULTS.home.hero.title);
      await s.browser.post(`${s.fill}/${first.id}/approve`).expect(404);

      const second = await propose(s, { pictures: true, group: "about", note: answer({ "about.title": { en: "Who we are" } }) });
      const picture = second.proposed!["about.picture"] as string;
      await s.browser.delete(`${s.base}/files/${picture}`).expect(204);
      expect((await s.browser.post(`${s.fill}/${second.id}/approve`).expect(200)).body.data.proposal).toBe("applied");
      const after = await settings(s);
      expect(after.about.title).toEqual({ en: "Who we are", ar: DEFAULTS.about.title.ar });
      expect(after.about.picture).toBeNull();

      // Another workspace's proposal is not there.
      const other = await store(5_000, "owner-2@example.test", "test-store-2");
      await publish(other.storeId);
      const theirs = await propose(other, { note: answer({ "home.hero.title": { en: "Theirs" } }) });
      await s.browser.post(`${s.fill}/${theirs.id}/approve`).expect(404);
      await s.browser.post(`${s.fill}/${theirs.id}/discard`).expect(404);
      expect((await other.browser.get(other.fill).expect(200)).body.data.latest.proposal).toBe("open");
    });

    it("a store published between the asking and the run gets a proposal, not a changed site", async () => {
      const s = await store();
      const asked = (await s.browser.post(s.fill, body({ note: answer({ "home.hero.title": { en: "Proposed title" } }) })).expect(201)).body.data;
      await publish(s.storeId);
      await runFill(asked.id);
      expect(await latest(s)).toMatchObject({ status: "done", proposal: "open", filled: 1 });
      expect((await settings(s)).home.hero.title).toEqual(DEFAULTS.home.hero.title);
    });
  });

  it("ends as failed with its reason, writing nothing: no credits, an answer with nothing usable, the model away", async () => {
    const poor = await store(0);
    const asked = (await poor.browser.post(poor.fill, body({ note: answer({ "home.hero.title": { en: "Bags that last" } }) })).expect(201)).body.data;
    await runFill(asked.id);
    expect(await latest(poor)).toMatchObject({ status: "failed", error: "credits_exhausted", filled: 0, credits: 0 });
    expect((await settings(poor)).home.hero.title).toEqual(DEFAULTS.home.hero.title);
    // The site still works by hand.
    await poor.browser.patch(`${poor.base}/store/site`, body({ changes: { "home.hero.title": { en: "Typed by hand", ar: "" } } })).expect(200);

    const s = await store(5_000, "owner-2@example.test", "test-store-2");
    // No JSON that names a text: the model's words are charged, and nothing is written.
    const empty = (await s.browser.post(s.fill, body({ note: "Make it warmer" })).expect(201)).body.data;
    await runFill(empty.id);
    const failed = (await latest(s))!;
    expect(failed).toMatchObject({ status: "failed", error: "nothing_usable", filled: 0 });
    expect(failed.credits).toBeGreaterThan(0);
    // A text too long for its setting is left out; with nothing else, nothing is usable.
    const long = (await s.browser.post(s.fill, body({ group: "hero", note: answer({ "home.hero.title": { en: "x".repeat(400) } }) })).expect(201)).body.data;
    await runFill(long.id);
    expect(await latest(s)).toMatchObject({ status: "failed", error: "nothing_usable" });

    const away = (await s.browser.post(s.fill, body({ note: "+unavailable" })).expect(201)).body.data;
    await runFill(away.id);
    expect(await latest(s)).toMatchObject({ status: "failed", error: "failed", filled: 0 });
    expect(await t.prisma.storeTemplateSettings.count({ where: { storeId: s.storeId } })).toBe(0);
  });

  it("ends a run its worker lost, so the store is not held by it", async () => {
    const s = await store();
    const lost = (await s.browser.post(s.fill, body()).expect(201)).body.data;
    t.clock.advance((FILL_STUCK_MINUTES + 1) * 60_000);
    await s.browser.signInCustomer(s.owner.email);
    expect(await latest(s)).toMatchObject({ id: lost.id, status: "failed", error: "failed" });
    await s.browser.post(s.fill, body()).expect(201);
    // The lost one, found by a worker after all, does nothing.
    await runFill(lost.id);
    expect(await t.prisma.aiCall.count({ where: { action: "site.fill" } })).toBe(0);
  });

  it("is closed in a locked workspace, counted for staff, and gone with the store", async () => {
    const s = await store();
    const asked = (await s.browser.post(s.fill, body({ note: answer({ "home.hero.title": { en: "Bags that last" } }) })).expect(201)).body.data;
    await runFill(asked.id);
    const nothing = (await s.browser.post(s.fill, body({ note: "Nothing usable" })).expect(201)).body.data;
    await runFill(nothing.id);
    await s.browser.post(s.fill, body()).expect(201);
    expect((await admin.get("/v1/admin/stores/numbers").expect(200)).body.data).toMatchObject({ fillsUsed: 1, fillsFailed: 1, fillsRunning: 1 });

    await t.prisma.workspace.update({ where: { id: s.workspaceId }, data: { lockedAt: t.clock.now() } });
    expect((await s.browser.post(s.fill, body()).expect(403)).body.errorCode).toBe("workspace_locked");
    await t.prisma.store.delete({ where: { id: s.storeId } });
    expect(await t.prisma.storeSiteFill.count()).toBe(0);
  });
});

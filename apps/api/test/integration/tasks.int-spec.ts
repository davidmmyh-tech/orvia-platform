import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import type { Redis } from "ioredis";
import sharp from "sharp";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import type { SimulatedMediaModel } from "@/infra/providers/media/adapters/simulated-media.adapter";
import { MEDIA_MODEL } from "@/infra/providers/media/media.port";
import { REDIS } from "@/infra/redis/redis.module";
import { Files, LOGO_MARK } from "@/modules/core/files/files.module";
import { CAMPAIGN_STYLES, NO_PRODUCT_RULE, Plans, Posts, RUN_TASKS_QUEUE, TASK_STUCK_MINUTES, TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** The simulated text model costs a micro-dollar a token; a picture costs a cent. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const PICTURE_CREDITS = 100;

const TASKS = [
  { role: "social", what: "A landing page for the gift sets", products: ["Classic tote"], waitsFor: null },
  { role: "designer", what: "A banner for the page", products: [], waitsFor: 1 },
  { role: "social", what: "Three posts announcing it", products: [], waitsFor: null },
];

/** docs/features/plan-and-tasks.md */
describe("Running a campaign's tasks (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents", "ai_media"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterAll(() => t.app.close());

  const runner = () => t.app.get(TaskRunner, { strict: false });
  const queue = () => t.app.get<Queue>(getQueueToken(RUN_TASKS_QUEUE), { strict: false });
  const woken = async () => (await queue().getJobs(["waiting", "delayed", "prioritized"])).map((job) => job.data.workspaceId as string);

  /** A prepared workspace with `credits`, and a campaign whose plan (`tasks`) is approved. */
  async function setUp(tasks: object[] = TASKS, credits = 2_000, email = "owner-1@example.test") {
    const a = await fx.account(email);
    await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const { campaignId } = await startCampaign(a.browser, workspaceId, "Winter launch, push the gift sets");
    const campaign = `/v1/workspaces/${workspaceId}/campaigns/${campaignId}`;
    // The simulated model repeats the request, so a summary that is a plan in JSON comes back as the Team chat's answer.
    await a.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks }) }).expect(200);
    await a.browser.post(`${campaign}/plan`).expect(200);
    await a.browser.put(`${campaign}/summary`, { summary: "Gift sets first, free delivery in December" }).expect(200);
    const approved = (await a.browser.post(`${campaign}/plan/approve`).expect(200)).body.data;
    return { ...a, workspaceId, campaignId, campaign, plan: `${campaign}/plan`, ids: approved.tasks.map((task: { id: string }) => task.id) as string[] };
  }
  const plan = async (a: { browser: Browser; plan: string }) => (await a.browser.get(a.plan).expect(200)).body.data.tasks as Array<{ id: string; status: string; error: string | null; credits: number }>;
  const statuses = async (a: { browser: Browser; plan: string }) => (await plan(a)).map((task) => task.status);
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;
  const setCredits = (accountId: string, monthly: number) => t.prisma.creditBalance.update({ where: { accountId }, data: { monthly } });

  describe("running", () => {
    it("approving asks the worker; a run makes each ready task's draft, charged, and leaves it in review", async () => {
      const a = await setUp();
      expect(await woken()).toEqual([a.workspaceId]);
      expect(await statuses(a)).toEqual(["queued", "waiting", "queued"]);
      const before = await balance(a.accountId);

      expect(await runner().runWorkspace(a.workspaceId)).toBe(2);
      const tasks = await plan(a);
      expect(tasks.map((task) => task.status)).toEqual(["in_review", "waiting", "in_review"]);
      expect(tasks.map((task) => task.error)).toEqual([null, null, null]);
      expect(tasks[0]!.credits).toBeGreaterThan(0);
      expect(tasks[1]!.credits).toBe(0);

      const drafts = await t.prisma.taskDraft.findMany({ orderBy: { createdAt: "asc" } });
      expect(drafts.map((draft) => [draft.taskId, draft.version, draft.fileId])).toEqual([
        [a.ids[0], 1, null],
        [a.ids[2], 1, null],
      ]);
      // What the role was asked: the campaign, the summary, the product and the task. The system turn (role and brief) is not repeated.
      expect(drafts[0]!.text).toContain("[Your task] A landing page for the gift sets");
      expect(drafts[0]!.text).toContain("[Products this task is about] Classic tote");
      expect(drafts[0]!.text).toContain("Gift sets first, free delivery in December");
      const used = tasks[0]!.credits + tasks[2]!.credits;
      expect(drafts.map((draft) => draft.credits)).toEqual([tasks[0]!.credits, tasks[2]!.credits]);
      expect(before - (await balance(a.accountId))).toBe(used);
      expect(await t.prisma.aiCall.count({ where: { action: "team.task", status: "complete" } })).toBe(2);
      expect((await a.browser.get(a.campaign).expect(200)).body.data.state).toBe("preparing");

      // Run twice: nothing is made twice.
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect(await t.prisma.taskDraft.count()).toBe(2);
    });

    it("posts fewer than were decided are asked for once more, and never approved by themselves", async () => {
      // The simulated model repeats its request: one post, whatever number was decided.
      const a = await setUp([{ role: "social", what: "Posts for the whole month", products: [], waitsFor: null, brief: { posts: 3, mix: "sale" } }]);
      await t.prisma.roleAutoApproval.create({ data: { workspaceId: a.workspaceId, role: "social", enabledById: a.owner.id, enabledAt: t.clock.now() } });
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(await statuses(a)).toEqual(["in_review"]);
      expect(await t.prisma.aiCall.count({ where: { action: "team.task", status: "complete" } })).toBe(2);
      expect((await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[0]! } })).text).toMatch(/Write exactly 3 posts[\s\S]*Post 1: offer\s+Post 2: show\s+Post 3: last/);
    });

    it("every picture of a campaign is drawn in its look, in the same words, and the draft keeps the Designer's words alone", async () => {
      const a = await setUp([{ role: "designer", what: "Two pictures", products: [], waitsFor: null }, { role: "designer", what: "One more", products: [], waitsFor: null }]);
      await t.prisma.campaignPlan.updateMany({ where: { campaignId: a.campaignId }, data: { style: "retro" } });
      const media = t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
      media.requests.length = 0;
      expect(await runner().runWorkspace(a.workspaceId)).toBe(2);
      const prompts = media.requests.filter((request) => request.kind === "image").map((request) => request.prompt!);
      expect(prompts.length).toBeGreaterThanOrEqual(2);
      for (const prompt of prompts) expect(prompt).toContain(CAMPAIGN_STYLES.retro.look);
      // No photo of a product was given and the tasks name none: the Designer and the image model are both told to show no product.
      for (const prompt of prompts) expect(prompt).toContain(NO_PRODUCT_RULE);
      expect((await t.prisma.taskDraft.findMany({ select: { text: true } })).every((draft) => draft.text.includes("no picture shows the product"))).toBe(true);
      expect((await t.prisma.taskDraftPicture.findMany({ select: { prompt: true } })).every((picture) => !picture.prompt.includes("The look, the same in every picture of this set"))).toBe(true);
    });

    it("each picture is drawn from the photos of its own products: two together, one alone, and one with no photo never from another's", async () => {
      await t.setFlag("brand_assets", true);
      const a = await setUp([{ role: "designer", what: "Pictures of the range", products: [], waitsFor: null }]);
      const png = async (color: string) => (await a.browser.upload(`/v1/workspaces/${a.workspaceId}/files`, { kind: "photo" }, { bytes: await sharp({ create: { width: 64, height: 64, channels: 3, background: color } }).png().toBuffer(), name: "photo.png", type: "image/png" }).expect(201)).body.data.id as string;
      const [tote, wallet] = [await png("#a00"), await png("#00a")];
      const picture = (shows: string, ...products: Array<[string, string[]]>) => ({ shows, products: products.map(([name, photos]) => ({ name, photos })), format: null, on: null });
      const brief = { pictures: [picture("Both", ["Classic tote", [tote]], ["Slim wallet", [wallet]]), picture("The wallet", ["Slim wallet", [wallet]]), picture("The holder", ["Card holder", []])] };
      await t.prisma.campaignTask.updateMany({ where: { id: a.ids[0]! }, data: { sourceFileIds: [tote, wallet], brief } });
      const asked: string[] = [];
      jest.spyOn(t.app.get<SimulatedTextModel>(TEXT_MODEL), "stream").mockImplementationOnce(async function* (request) {
        asked.push(request.turns.at(-1)!.content);
        yield { type: "start", taskId: "task-1" };
        yield { type: "text", text: "### Picture: | square\nOne.\n\n### Picture: | square\nTwo.\n\n### Picture: | square\nThree.\n\n### Picture: | square\nFour." };
        yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
      });
      const media = t.app.get<SimulatedMediaModel>(MEDIA_MODEL);
      media.requests.length = 0;
      try {
        expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      } finally {
        jest.restoreAllMocks();
      }
      expect(asked[0]).toContain("1. Both | these products together: product 1, Classic tote (photo 1); product 2, Slim wallet (photo 2)");
      expect(asked[0]).toContain("3. The holder | not shown, there is no photo to draw it from: Card holder | no product");
      const drawn = media.requests.filter((request) => request.kind === "image");
      // The fourth was not decided: with several products it could be about any of them, so it shows none.
      expect(drawn.map((request) => request.inputs ?? 0)).toEqual([2, 1, 0, 0]);
      expect(drawn[0]!.prompt).toContain("product 1 is in photo 1; product 2 is in photo 2");
      expect(drawn.map((request) => request.prompt!.includes(NO_PRODUCT_RULE))).toEqual([false, false, true, true]);
    });

    it("a waiting task starts once what it waits for is approved, from that draft; the Designer's draft is a picture", async () => {
      const a = await setUp();
      await runner().runWorkspace(a.workspaceId);
      await t.prisma.campaignTask.update({ where: { id: a.ids[0]! }, data: { status: "approved" } });
      await t.prisma.taskDraft.updateMany({ where: { taskId: a.ids[0]! }, data: { text: "The approved page text" } });
      await queue().drain();

      expect(await runner().sweep()).toBe(1);
      expect(await woken()).toEqual([a.workspaceId]);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const banner = (await plan(a))[1]!;
      expect(banner).toMatchObject({ status: "in_review", error: null });
      const draft = await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[1]! } });
      // The Designer after the Social manager is given its posts, numbered.
      expect(draft.text).toContain("[Posts to make pictures for] Post 1 (no channel): The approved page text");
      const file = await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: draft.fileId! } });
      expect(file).toMatchObject({ workspaceId: a.workspaceId, mimeType: "image/png", width: 1024, height: 1024, uploadedById: a.owner.id });
      // Temporary until someone saves it, like every file the team makes.
      expect(file.expiresAt).not.toBeNull();
      expect(banner.credits).toBeGreaterThan(PICTURE_CREDITS);
      expect(draft.credits).toBe(banner.credits);
      expect(await t.prisma.aiCall.count({ where: { action: "team.design", kind: "image", status: "complete" } })).toBe(1);
      // A business with no logo: none is spoken of, none is put.
      expect(draft.text).not.toContain("[The logo]");
    });

    it("the Designer of a campaign puts the business's logo on each picture, on the side its words keep (the right in Arabic), and is told to leave that place free", async () => {
      const a = await setUp([{ role: "designer", what: "A banner", products: [], waitsFor: null }]);
      const logo = await sharp({ create: { width: 300, height: 100, channels: 3, background: { r: 200, g: 0, b: 0 } } }).png().toBuffer();
      await t.setFlag("brand_assets", true);
      await a.browser.upload(`/v1/workspaces/${a.workspaceId}/files`, { kind: "logo", slot: "main" }, { bytes: logo, name: "logo.png" }).expect(201);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const draft = await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[0]! } });
      expect(draft.text).toContain("[The logo] The business's own logo is put on every picture after it is drawn: in the top right corner");
      const made = await t.app.get(Files).pictureBytes(a.workspaceId, draft.fileId!);
      const margin = Math.round(1024 * LOGO_MARK.margin);
      const at = async (left: number, top: number) => [...(await sharp(made!.bytes).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
      expect(await sharp(made!.bytes).metadata()).toMatchObject({ format: "png", width: 1024, height: 1024 });
      expect(await at(1024 - margin - 3, margin + 2)).toEqual([200, 0, 0]);
      expect(await at(1024 - margin + 3, margin - 3)).not.toEqual([200, 0, 0]);
      expect(await at(1000, 1000)).not.toEqual([200, 0, 0]);
    });

    it("one run at a time per workspace, and nothing while the flag is off", async () => {
      const a = await setUp();
      const [first, second] = await Promise.all([runner().runWorkspace(a.workspaceId), runner().runWorkspace(a.workspaceId)]);
      expect([first, second].sort()).toEqual([0, 2]);

      const b = await setUp(TASKS, 2_000, "owner-2@example.test");
      await queue().drain();
      await t.setFlag("agents", false);
      expect(await runner().sweep()).toBe(0);
      expect(await runner().runWorkspace(b.workspaceId)).toBe(0);
      expect(await t.prisma.campaignTask.count({ where: { workspaceId: b.workspaceId, status: "queued" } })).toBe(2);
      await t.setFlag("agents", true);
      expect(await runner().sweep()).toBe(1);
      expect(await runner().runWorkspace(b.workspaceId)).toBe(2);
    });
  });

  describe("reviewing a draft", () => {
    const task = (a: { workspaceId: string }, id: string) => `/v1/workspaces/${a.workspaceId}/team/tasks/${id}`;
    const counts = async (a: { browser: Browser; workspaceId: string }) => Object.fromEntries(((await a.browser.get(`/v1/workspaces/${a.workspaceId}/team`).expect(200)).body.data.roles as Array<{ id: string; tasks: object }>).map((role) => [role.id, role.tasks]));
    const none = { inReview: 0, working: 0, queued: 0, waiting: 0, failed: 0 };

    it("the team says where each role's tasks are; approving a draft ends its task and starts the one that waited", async () => {
      const a = await setUp();
      expect(await counts(a)).toEqual({ social: { ...none, queued: 2 }, designer: { ...none, waiting: 1 }, video: none, product: none, store: none, web: none });
      // Nothing to review yet.
      expect((await a.browser.post(`${task(a, a.ids[0]!)}/approve`).expect(409)).body.errorCode).toBe("task_not_in_review");
      await runner().runWorkspace(a.workspaceId);
      expect(await counts(a)).toMatchObject({ social: { ...none, inReview: 2 }, designer: { ...none, waiting: 1 } });

      const read = (await a.browser.get(task(a, a.ids[0]!)).expect(200)).body.data;
      expect(read).toMatchObject({ taskId: a.ids[0], role: "social", campaignId: a.campaignId, status: "in_review", error: null, changeNote: null, draft: { version: 1, fileId: null } });
      // The draft says what it cost, as the plan does for its task.
      expect(read.draft.credits).toBeGreaterThan(0);
      expect(read.draft.credits).toBe((await plan(a))[0]!.credits);
      await queue().drain();
      // Any member approves.
      const member = await fx.member(a.accountId, [a.workspaceId], "member-1@example.test", "member");
      expect((await member.browser.post(`${task(a, a.ids[0]!)}/approve`).expect(200)).body.data).toMatchObject({ status: "approved", draft: { version: 1 } });
      expect(await woken()).toEqual([a.workspaceId]);
      // Twice: the second is refused, nothing changes.
      expect((await a.browser.post(`${task(a, a.ids[0]!)}/approve`).expect(409)).body.errorCode).toBe("task_not_in_review");
      expect((await a.browser.post(`${task(a, a.ids[0]!)}/changes`, { note: "Shorter" }).expect(409)).body.errorCode).toBe("task_not_in_review");

      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(await statuses(a)).toEqual(["approved", "in_review", "in_review"]);
      expect(await counts(a)).toMatchObject({ social: { ...none, inReview: 1 }, designer: { ...none, inReview: 1 } });
      // The role's list puts what waits for review first.
      await a.browser.post(`${task(a, a.ids[2]!)}/approve`).expect(200);
      expect((await a.browser.get(a.campaign).expect(200)).body.data.state).toBe("preparing");
      await a.browser.post(`${task(a, a.ids[1]!)}/approve`).expect(200);
      expect((await a.browser.get(a.campaign).expect(200)).body.data.state).toBe("created");
    });

    it("asking for changes sends the draft back with the note; the role writes it again from both, as the next version", async () => {
      const a = await setUp();
      await runner().runWorkspace(a.workspaceId);
      await t.prisma.taskDraft.updateMany({ where: { taskId: a.ids[0]! }, data: { text: "The first page text" } });
      const path = `/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[0]!}`;
      expect((await a.browser.post(`${path}/changes`, { note: "  " }).expect(400)).body.details).toEqual([{ field: "note", rule: "minLength" }]);
      expect((await a.browser.post(`${path}/changes`, { note: "x".repeat(1001) }).expect(400)).body.details).toEqual([{ field: "note", rule: "maxLength" }]);
      await queue().drain();
      const sent = (await a.browser.post(`${path}/changes`, { note: "  Shorter, open with free delivery " }).expect(200)).body.data;
      expect(sent).toMatchObject({ status: "changes_requested", changeNote: "Shorter, open with free delivery", draft: { version: 1 } });
      expect(await woken()).toEqual([a.workspaceId]);
      // It counts as in line, and what waits for it still waits.
      expect((await a.browser.get(`/v1/workspaces/${a.workspaceId}/team`).expect(200)).body.data.roles.find((role: { id: string }) => role.id === "social").tasks).toEqual({ inReview: 1, working: 0, queued: 1, waiting: 0, failed: 0 });

      const before = (await plan(a))[0]!.credits;
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const again = (await a.browser.get(path).expect(200)).body.data;
      expect(again).toMatchObject({ status: "in_review", changeNote: null, draft: { version: 2 } });
      // The second draft says its own cost, not the task's total.
      expect(again.draft.credits).toBe((await plan(a))[0]!.credits - before);
      expect(again.draft.text).toContain("[Your last draft] The first page text");
      expect(again.draft.text).toContain("Shorter, open with free delivery");
      expect((await plan(a))[0]!.credits).toBeGreaterThan(before);
      expect(await statuses(a)).toEqual(["in_review", "waiting", "in_review"]);
    });

    it("asking for changes on one picture of the Designer's set makes only that picture again; the others are kept", async () => {
      const a = await setUp();
      await runner().runWorkspace(a.workspaceId);
      await a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[0]!}/approve`).expect(200);
      await runner().runWorkspace(a.workspaceId);
      // The Designer's set: its first picture, and a second one for post 2.
      const first = await t.prisma.taskDraftPicture.findFirstOrThrow({ where: { draft: { taskId: a.ids[1]! } } });
      await t.prisma.taskDraftPicture.create({ data: { draftId: first.draftId, workspaceId: a.workspaceId, position: 1, format: "tall", forPosts: [2], prompt: "A hand lifting a can.", fileId: first.fileId, createdAt: first.createdAt } });
      const path = `/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[1]!}`;
      expect((await a.browser.post(`${path}/changes`, { note: "At night", picture: 3 }).expect(400)).body.details).toEqual([{ field: "picture", rule: "max" }]);
      expect((await a.browser.post(`${path}/changes`, { note: "At night", picture: 0 }).expect(400)).body.details).toEqual([{ field: "picture", rule: "min" }]);
      // A text draft holds no picture to make again.
      expect((await a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[2]!}/changes`, { note: "At night", picture: 1 }).expect(400)).body.details).toEqual([{ field: "picture", rule: "max" }]);
      expect((await a.browser.post(`${path}/changes`, { note: "At night", picture: 2 }).expect(200)).body.data).toMatchObject({ status: "changes_requested", changeNote: "At night", changePicture: 2 });

      const before = (await plan(a))[1]!.credits;
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      const again = (await a.browser.get(path).expect(200)).body.data;
      expect(again).toMatchObject({ status: "in_review", changeNote: null, changePicture: null, draft: { version: 2 } });
      // The first picture is the same file; the second is a new one, for the same post and in the same shape.
      expect(again.draft.pictures).toHaveLength(2);
      expect(again.draft.pictures[0]).toEqual({ id: expect.any(String), fileId: first.fileId, format: "square", forPosts: [] });
      // Each picture keeps the model that drew it, for a rating of it (output-feedback.md).
      expect(await t.prisma.taskDraftPicture.findUniqueOrThrow({ where: { id: again.draft.pictures[0].id } })).toMatchObject({ provider: "simulated", model: expect.any(String) });
      expect(await t.prisma.taskDraft.findUniqueOrThrow({ where: { id: again.draft.id } })).toMatchObject({ provider: "simulated", model: expect.any(String) });
      expect(again.draft.pictures[1]).toMatchObject({ format: "tall", forPosts: [2] });
      expect(again.draft.pictures[1].fileId).not.toBe(first.fileId);
      const made = await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: again.draft.pictures[1].fileId } });
      expect([made.width, made.height]).toEqual([576, 1024]);
      // The Designer was asked for that one picture only, and one picture was charged.
      const prompt = (await t.prisma.taskDraftPicture.findFirstOrThrow({ where: { draft: { taskId: a.ids[1]!, version: 2 }, position: 1 } })).prompt;
      expect(prompt).toContain("[Picture 2 of your set, as you described it] A hand lifting a can.");
      expect(prompt).toContain("At night");
      expect(again.draft.text).toContain("| tall");
      expect((await plan(a))[1]!.credits).toBeGreaterThan(before);
      expect(await t.prisma.aiCall.count({ where: { action: "team.design", kind: "image", status: "complete" } })).toBe(2);
    });

    it("is for the workspace's people only, and closed with the flag", async () => {
      const a = await setUp();
      await runner().runWorkspace(a.workspaceId);
      const path = `/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[0]!}`;
      const stranger = await fx.account("owner-2@example.test");
      await stranger.browser.get(path).expect(404);
      await stranger.browser.post(`${path}/approve`).expect(404);
      // A task of another workspace is not found through one's own.
      await stranger.browser.post(`/v1/workspaces/${stranger.workspaces[0]!.id}/team/tasks/${a.ids[0]!}/approve`).expect(404);
      await a.browser.get(`/v1/workspaces/${a.workspaceId}/team/tasks/00000000-0000-4000-8000-000000000000`).expect(404);
      await t.setFlag("agents", false);
      expect((await a.browser.post(`${path}/approve`).expect(403)).body.errorCode).toBe("team_closed");
    });
  });

  describe("posts (docs/features/posts-and-calendar.md)", () => {
    const DRAFT = "Post these in launch week.\n\n### Post: instagram\n**Caption:** Gift sets are here.\n**Call to action:** Shop now.\n**Hashtags:** #gifts #winter\n\n### Post: facebook\nFree delivery in December.";
    /** The same posts, with the Social manager's schedule; the third has none. */
    const PLANNED = "### Post: instagram | day 1 | 18:30\nGift sets are here.\n\n### Post: facebook | day 3\nFree delivery in December.\n\n### Post: tiktok\nLast day to order.";
    const approve = (a: { browser: Browser; workspaceId: string }, id: string) => a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${id}/approve`).expect(200);
    // The test's clock says 5 January 2026, 09:00 UTC.
    const posts = (a: { workspaceId: string }, query = "?from=2026-01-01T00:00:00.000Z&to=2026-02-01T00:00:00.000Z") => `/v1/workspaces/${a.workspaceId}/posts${query}`;

    /** A campaign with every task approved: the Social manager's draft holds two marked posts, and the Designer made a banner. */
    async function created(draft = DRAFT, utcOffsetMinutes?: number, beforeLast: (a: Awaited<ReturnType<typeof setUp>>) => Promise<void> = async () => undefined) {
      const a = await setUp([TASKS[2]!, { role: "designer", what: "A picture for the posts", products: [], waitsFor: 1 }]);
      await runner().runWorkspace(a.workspaceId);
      await t.prisma.taskDraft.updateMany({ where: { taskId: a.ids[0]! }, data: { text: draft } });
      await approve(a, a.ids[0]!);
      // Not created yet: the Designer's task is still open.
      expect(await t.prisma.post.count()).toBe(0);
      await runner().runWorkspace(a.workspaceId);
      await beforeLast(a);
      // The approval that creates the campaign carries the person's clock.
      await a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[1]!}/approve`, utcOffsetMinutes === undefined ? undefined : { utcOffsetMinutes }).expect(200);
      return a;
    }

    it("are stored once the campaign is created: each marked post of the Social manager's draft, with the linked picture", async () => {
      const a = await created();
      expect((await a.browser.get(a.campaign).expect(200)).body.data.state).toBe("created");
      const picture = (await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[1]! } })).fileId;
      const listed = (await a.browser.get(posts(a)).expect(200)).body.data;
      // No day in the draft: one a day from tomorrow, at 9:00 (Egypt's time: no clock came with the approval).
      expect(listed.posts.map((post: { channel: string; caption: string; fileId: string; campaignId: string; scheduledAt: string }) => [post.channel, post.caption, post.fileId, post.campaignId, post.scheduledAt])).toEqual([
        ["instagram", "Gift sets are here.", picture, a.campaignId, "2026-01-06T07:00:00.000Z"],
        ["facebook", "Free delivery in December.", picture, a.campaignId, "2026-01-07T07:00:00.000Z"],
      ]);
      // Each part on its own, as it will be published.
      expect(listed.posts[0]).toMatchObject({ callToAction: "Shop now.", hashtags: ["gifts", "winter"] });
      expect(listed.posts[1]).toMatchObject({ callToAction: null, hashtags: [] });
      expect(listed.posts[0].campaignTitle).toBe("Winter launch, push the gift sets");
      // Named by what was asked for: the simulated Designer gives no title.
      expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: picture! } })).originalName).toBe("A picture for the posts");
      // A picture a post uses is kept: no longer deleted within days, and counted in the account's storage.
      const kept = await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: picture! }, select: { expiresAt: true, sizeBytes: true, variants: { select: { expiresAt: true } } } });
      expect(kept.expiresAt).toBeNull();
      expect(kept.variants.map((variant) => variant.expiresAt)).toEqual([null]);
      expect((await t.prisma.workspace.findUniqueOrThrow({ where: { id: a.workspaceId } })).storageBytes).toBeGreaterThanOrEqual(kept.sizeBytes);
      // Stored once.
      expect(await t.app.get(Posts, { strict: false }).storeForCampaign(a.workspaceId, a.campaignId)).toBe(0);
      expect(await t.prisma.post.count()).toBe(2);
    });

    describe("an approved plan changed in the chat and approved again", () => {
      const plans = () => t.app.get(Plans, { strict: false });
      const change = (a: Awaited<ReturnType<typeof setUp>>, tasks: object[]) => plans().adopt({ accountId: a.accountId, workspaceId: a.workspaceId, role: "owner" } as never, a.owner.id, a.campaignId, tasks);
      const stored = () => t.prisma.post.findMany({ orderBy: [{ scheduledAt: "asc" }], select: { id: true, taskId: true, caption: true, fileId: true } });

      it("a new picture for its posts keeps them, their words and their days, and is put on them once approved", async () => {
        const a = await setUp([TASKS[2]!]);
        await runner().runWorkspace(a.workspaceId);
        await t.prisma.taskDraft.updateMany({ where: { taskId: a.ids[0]! }, data: { text: DRAFT } });
        await approve(a, a.ids[0]!);
        const before = await stored();
        expect(before.map((post) => post.fileId)).toEqual([null, null]);
        // The Team chat is told what there is, by id, with the days.
        const conversation = await t.prisma.chatConversation.findUniqueOrThrow({ where: { campaignId: a.campaignId }, select: { id: true } });
        const told = await plans().standing(a.workspaceId, conversation.id);
        expect(told).toContain(`- task ${a.ids[0]!}: social, done: made and approved`);
        expect(told).toMatch(/Tuesday,? 6 January 2026.*tomorrow, scheduled/);
        expect(told).toContain("no picture");

        await change(a, [{ role: "designer", what: "A Ramadan picture", waitsFor: null }]);
        expect(await stored()).toEqual(before);
        expect((await a.browser.get(a.campaign).expect(200)).body.data.state).toBe("preparing");
        await runner().runWorkspace(a.workspaceId);
        const added = (await plan(a)).at(-1)!;
        expect(added.status).toBe("in_review");
        await approve(a, added.id);
        const picture = (await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: added.id } })).fileId;
        expect(await stored()).toEqual(before.map((post) => ({ ...post, fileId: picture })));
      });

      it("a picture that was tied to no posts is put on them when the campaign's posts are stored again", async () => {
        const a = await setUp([TASKS[2]!, { role: "designer", what: "A picture", products: [], waitsFor: null }]);
        // As it was left on 2026-12-26: made and approved, waiting for nothing, with the posts stored without it.
        await t.prisma.campaignTask.update({ where: { id: a.ids[1]! }, data: { waitsForId: null, status: "queued" } });
        await runner().runWorkspace(a.workspaceId);
        await t.prisma.taskDraft.updateMany({ where: { taskId: a.ids[0]! }, data: { text: DRAFT } });
        await t.prisma.campaignTask.updateMany({ where: { campaignId: a.campaignId }, data: { status: "approved" } });
        await t.app.get(Posts, { strict: false }).storeForCampaign(a.workspaceId, a.campaignId);
        const picture = (await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[1]! } })).fileId;
        await t.prisma.post.updateMany({ data: { fileId: null } });
        await t.prisma.campaignPlan.updateMany({ data: { postsStoredAt: null } });
        await runner().sweep();
        expect((await stored()).map((post) => post.fileId)).toEqual([picture, picture]);
      });

      it("a post written again comes off the calendar at once, one that went out stays, and only the new ones are stored", async () => {
        const a = await created();
        const [first, second] = await stored();
        await t.prisma.post.update({ where: { id: first!.id }, data: { publishState: "published" } });
        await change(a, [{ role: "social", what: "One warmer post", waitsFor: null, changes: a.ids[0] }]);
        expect((await stored()).map((post) => post.id)).toEqual([first!.id]);
        const tasks = await t.prisma.campaignTask.findMany({ where: { campaignId: a.campaignId }, orderBy: { position: "asc" } });
        expect(tasks.map((task) => [task.role, task.status])).toEqual([["social", "cancelled"], ["designer", "approved"], ["social", "queued"]]);
        // The picture it had is the new one's.
        expect(tasks[1]!.waitsForId).toBe(tasks[2]!.id);
        await runner().runWorkspace(a.workspaceId);
        await t.prisma.taskDraft.updateMany({ where: { taskId: tasks[2]!.id }, data: { text: "### Post: facebook | day 2 | 20:00\n\nA warmer one." } });
        await approve(a, tasks[2]!.id);
        const after = await stored();
        expect(after).toHaveLength(2);
        expect(after.map((post) => post.id)).not.toContain(second!.id);
        expect(after.find((post) => post.id !== first!.id)).toMatchObject({ taskId: tasks[2]!.id, caption: "A warmer one.", fileId: second!.fileId });
      });

      it("a change to a task that is no longer there changes nothing", async () => {
        const a = await created();
        const before = await stored();
        await expect(change(a, [{ role: "social", what: "Another", waitsFor: null, changes: "11111111-1111-4111-8111-111111111111" }])).rejects.toMatchObject({ errorCode: "plan_changed" });
        expect(await stored()).toEqual(before);
        expect(await t.prisma.campaignTask.count({ where: { campaignId: a.campaignId } })).toBe(2);
      });
    });

    it("a campaign created before posts existed gets them from the worker's sweep, once; a removed post does not come back", async () => {
      const a = await created();
      // As it was before posts existed: created, with none stored.
      await t.prisma.post.deleteMany();
      await t.prisma.campaignPlan.updateMany({ data: { postsStoredAt: null } });
      await t.prisma.campaignTask.updateMany({ data: { postsStoredAt: null } });
      // A campaign still being prepared is left alone.
      const b = await setUp([TASKS[2]!], 2_000, "owner-3@example.test");
      await runner().runWorkspace(b.workspaceId);
      await runner().sweep();
      expect((await t.prisma.post.findMany()).map((post) => post.campaignId)).toEqual([a.campaignId, a.campaignId]);
      const [first] = (await a.browser.get(posts(a)).expect(200)).body.data.posts;
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/posts/${first.id}`).expect(204);
      await runner().sweep();
      expect(await t.prisma.post.count()).toBe(1);
    });

    it("each get their own picture from the Designer's set: the one that names the post, and none when no picture does", async () => {
      // The Designer was given the posts, numbered, and its draft is a set: here its one picture is for post 2.
      const a = await created(DRAFT, undefined, async (made) => {
        const work = (await made.browser.get(`/v1/workspaces/${made.workspaceId}/team/tasks/${made.ids[1]!}`).expect(200)).body.data;
        expect(work.draft.pictures).toEqual([{ id: expect.any(String), fileId: work.draft.fileId, format: "square", forPosts: [] }]);
        await t.prisma.taskDraftPicture.updateMany({ where: { draft: { taskId: made.ids[1]! } }, data: { forPosts: [2], format: "tall" } });
      });
      const picture = (await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[1]! } })).fileId;
      const listed = (await a.browser.get(posts(a)).expect(200)).body.data.posts;
      expect(listed.map((post: { fileId: string | null }) => post.fileId)).toEqual([null, picture]);
      // What the Designer worked from: the posts, not the draft around them.
      const prompt = (await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: a.ids[1]! } })).text;
      expect(prompt).toContain("[Posts to make pictures for] Post 1 (instagram): Gift sets are here. Shop now. Post 2 (facebook): Free delivery in December.");
      expect(prompt).not.toContain("Post these in launch week.");
    });

    it("go straight onto the days the Social manager planned, from tomorrow on the approver's clock; one with no day follows the one before", async () => {
      // 11:00 in UTC+2, so day 1 is the 6th there.
      const a = await created(PLANNED, -120);
      const listed = (await a.browser.get(posts(a)).expect(200)).body.data;
      expect(listed.posts.map((post: { channel: string; scheduledAt: string }) => [post.channel, post.scheduledAt])).toEqual([
        ["instagram", "2026-01-06T16:30:00.000Z"],
        ["facebook", "2026-01-08T07:00:00.000Z"],
        ["tiktok", "2026-01-09T07:00:00.000Z"],
      ]);
      // A clock that is not a clock is refused, and nothing is approved.
      const b = await setUp([TASKS[2]!], 2_000, "owner-3@example.test");
      await runner().runWorkspace(b.workspaceId);
      expect((await b.browser.post(`/v1/workspaces/${b.workspaceId}/team/tasks/${b.ids[0]!}/approve`, { utcOffsetMinutes: 5000 }).expect(400)).body.details).toEqual([{ field: "utcOffsetMinutes", rule: "max" }]);
      expect(await statuses(b)).toEqual(["in_review"]);
    });

    it("go on the date the person asked for, today's included, and one asked for at once goes out when it is approved", async () => {
      const a = await created("### Post: instagram | 2026-01-20 | 18:30\nGift sets are here.\n\n### Post: facebook | 2026-01-05 | 20:00\nTonight only.\n\n### Post: tiktok | now\nLast day to order.", -120);
      const listed = (await a.browser.get(posts(a)).expect(200)).body.data.posts as Array<{ channel: string; scheduledAt: string }>;
      const approvedAt = (await t.prisma.campaignPlan.findUniqueOrThrow({ where: { campaignId: a.campaignId }, select: { postsStoredAt: true } })).postsStoredAt!;
      expect(listed.map((post) => [post.channel, post.scheduledAt])).toEqual([
        ["tiktok", approvedAt.toISOString()],
        ["facebook", "2026-01-05T18:00:00.000Z"],
        ["instagram", "2026-01-20T16:30:00.000Z"],
      ]);
      // The draft says when each goes out in the same words.
      const draft = (await a.browser.get(`/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[0]!}`).expect(200)).body.data.draft.posts as Array<{ day: number | null; date: string | null; now: boolean; time: string | null }>;
      expect(draft.map(({ day, date, now, time }) => [day, date, now, time])).toEqual([[null, "2026-01-20", false, "18:30"], [null, "2026-01-05", false, "20:00"], [null, null, true, null]]);
    });

    it("the Social manager is told what day and what time it is in Egypt; a role that plans no day is not", async () => {
      const a = await setUp([TASKS[2]!, { role: "designer", what: "A banner", products: [], waitsFor: 1 }]);
      await runner().runWorkspace(a.workspaceId);
      await approve(a, a.ids[0]!);
      await runner().runWorkspace(a.workspaceId);
      const drafts = await t.prisma.taskDraft.findMany({ select: { text: true, task: { select: { role: true } } } });
      const told = (role: string) => drafts.find((draft) => draft.task.role === role)!.text;
      // The simulated model repeats what it is asked. 09:00 UTC on 5 January is 11:00 in Cairo.
      expect(told("social")).toMatch(/^Test reply: \[Today\] Monday,? 5 January 2026, in Egypt\..* It is 11:0\d there now\./);
      expect(told("designer")).toMatch(/^Test reply: \[Campaign goal\]/);
    });

    it("a person edits a post and moves it to another day; it shows in the days asked for, and always has a day", async () => {
      const a = await created();
      const [first] = (await a.browser.get(posts(a)).expect(200)).body.data.posts;
      const path = `/v1/workspaces/${a.workspaceId}/posts/${first.id}`;
      const body = { channel: "tiktok", caption: "Gift sets", callToAction: null, hashtags: [], scheduledAt: "2026-01-15T09:30:00.000Z" };
      expect((await a.browser.put(path, { ...body, caption: "  " }).expect(400)).body.details).toEqual([{ field: "caption", rule: "minLength" }]);
      expect((await a.browser.put(path, { ...body, scheduledAt: null }).expect(400)).body.details).toEqual([{ field: "scheduledAt", rule: "isDate" }]);
      expect((await a.browser.put(path, { ...body, channel: "fax" }).expect(400)).body.details).toEqual([{ field: "channel", rule: "isIn" }]);
      expect((await a.browser.put(path, { ...body, hashtags: "gifts" }).expect(400)).body.details[0]).toMatchObject({ field: "hashtags" });
      const saved = (await a.browser.put(path, { channel: "tiktok", caption: "  Gift sets are here, at last. ", callToAction: "  ", hashtags: ["#Gifts", "gifts", "new year"], scheduledAt: "2026-03-15T09:30:00.000Z" }).expect(200)).body.data;
      expect(saved).toMatchObject({ id: first.id, channel: "tiktok", caption: "Gift sets are here, at last.", callToAction: null, hashtags: ["Gifts", "new", "year"], scheduledAt: "2026-03-15T09:30:00.000Z" });
      expect((await a.browser.get(posts(a)).expect(200)).body.data.posts).toHaveLength(1);
      const march = (await a.browser.get(posts(a, "?from=2026-03-01T00:00:00.000Z&to=2026-04-01T00:00:00.000Z")).expect(200)).body.data;
      expect(march.posts.map((post: { id: string }) => post.id)).toEqual([first.id]);
      await a.browser.delete(path).expect(204);
      await a.browser.delete(path).expect(404);
      expect(await t.prisma.post.count()).toBe(1);
      // The draft it came from stays.
      expect(await t.prisma.taskDraft.count({ where: { taskId: a.ids[0]! } })).toBe(1);
    });

    it("needs real days, at most 62 of them; is for the workspace's people, and closed with the flag", async () => {
      const a = await created();
      await a.browser.get(posts(a, "")).expect(400);
      await a.browser.get(posts(a, "?from=nope&to=2027-02-01T00:00:00.000Z")).expect(400);
      expect((await a.browser.get(posts(a, "?from=2027-02-01T00:00:00.000Z&to=2027-01-01T00:00:00.000Z")).expect(400)).body.details).toEqual([{ field: "to", rule: "range" }]);
      await a.browser.get(posts(a, "?from=2027-01-01T00:00:00.000Z&to=2027-06-01T00:00:00.000Z")).expect(400);
      const [first] = (await a.browser.get(posts(a)).expect(200)).body.data.posts;
      const stranger = await fx.account("owner-2@example.test");
      await stranger.browser.get(posts(a)).expect(404);
      await stranger.browser.put(`/v1/workspaces/${stranger.workspaces[0]!.id}/posts/${first.id}`, { channel: null, caption: "Mine now", callToAction: null, hashtags: [], scheduledAt: "2026-01-15T09:30:00.000Z" }).expect(404);
      const member = await fx.member(a.accountId, [a.workspaceId], "member-1@example.test", "member");
      await member.browser.put(`/v1/workspaces/${a.workspaceId}/posts/${first.id}`, { channel: "facebook", caption: "Edited by a member", callToAction: "Order today.", hashtags: [], scheduledAt: "2026-01-15T09:30:00.000Z" }).expect(200);
      await t.setFlag("agents", false);
      expect((await a.browser.get(posts(a)).expect(403)).body.errorCode).toBe("team_closed");
    });

    it("a draft with no marked posts is one post; a campaign with no Social manager task stores none", async () => {
      const a = await setUp([TASKS[2]!]);
      await runner().runWorkspace(a.workspaceId);
      await approve(a, a.ids[0]!);
      const one = (await a.browser.get(posts(a)).expect(200)).body.data.posts;
      expect(one).toHaveLength(1);
      expect(one[0]).toMatchObject({ channel: null, fileId: null, scheduledAt: "2026-01-06T07:00:00.000Z" });
      const b = await setUp([{ role: "designer", what: "A banner", products: [], waitsFor: null }], 2_000, "owner-3@example.test");
      await runner().runWorkspace(b.workspaceId);
      await approve(b, b.ids[0]!);
      expect((await b.browser.get(posts(b)).expect(200)).body.data).toEqual({ posts: [] });
    });
  });

  describe("pausing and failing", () => {
    it("without credits a task stays queued with the reason, spends nothing, and runs once there are credits", async () => {
      const a = await setUp();
      await setCredits(a.accountId, 0);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect((await plan(a)).map((task) => [task.status, task.error, task.credits])).toEqual([
        ["queued", "credits_exhausted", 0],
        ["waiting", null, 0],
        ["queued", "credits_exhausted", 0],
      ]);
      expect(await t.prisma.aiCall.count({ where: { action: "team.task" } })).toBe(0);

      // A paused task is left alone for a while, then the sweep comes back to it.
      await queue().drain();
      expect(await runner().sweep()).toBe(0);
      // The person does not have to wait for it: running a paused task again asks the worker now, and with the reason still there it pauses again.
      expect((await a.browser.post(`${a.plan}/tasks/${a.ids[0]}/retry`).expect(200)).body.data.tasks[0]).toMatchObject({ status: "queued", error: null });
      expect(await woken()).toEqual([a.workspaceId]);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect((await plan(a))[0]).toMatchObject({ status: "queued", error: "credits_exhausted" });
      await queue().drain();
      // One that only waits for another task is not paused: there is nothing to run again.
      expect((await a.browser.post(`${a.plan}/tasks/${a.ids[1]}/retry`).expect(409)).body.errorCode).toBe("task_not_retryable");
      await setCredits(a.accountId, 500);
      t.clock.advance(11 * 60_000);
      expect(await runner().sweep()).toBe(1);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(2);
      expect(await statuses(a)).toEqual(["in_review", "waiting", "in_review"]);
    });

    it("the Designer's task waits while pictures are off, and the writing it paid for is counted", async () => {
      const a = await setUp([{ role: "designer", what: "A banner", products: [], waitsFor: null }]);
      await t.setFlag("ai_media", false);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      const [paused] = await plan(a);
      expect(paused).toMatchObject({ status: "queued", error: "ai_media_closed" });
      expect(paused!.credits).toBeGreaterThan(0);
      expect(await t.prisma.taskDraft.count()).toBe(0);

      await t.setFlag("ai_media", true);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect((await plan(a))[0]).toMatchObject({ status: "in_review", error: null });
    });

    it("fails a task whose picture is not made; a person runs it again", async () => {
      const a = await setUp([
        // No posts in the plan: with some, the Designer's task would wait for them (picturesAfterPosts).
        { role: "designer", what: "A banner +failed", products: [], waitsFor: null },
        { role: "designer", what: "A sign", products: [], waitsFor: null },
      ]);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect((await plan(a)).map((task) => [task.status, task.error])).toEqual([
        ["failed", "failed"],
        ["in_review", null],
      ]);
      // A picture that was not made costs the person nothing; the prompt's writing does.
      expect(await t.prisma.aiCall.count({ where: { action: "team.design", status: "failed", credits: 0 } })).toBe(1);
      expect(await t.prisma.aiCall.count({ where: { action: "team.task" } })).toBe(2);

      await queue().drain();
      const again = (await a.browser.post(`${a.plan}/tasks/${a.ids[0]}/retry`).expect(200)).body.data;
      expect(again.tasks[0]).toMatchObject({ status: "queued", error: null });
      expect(await woken()).toEqual([a.workspaceId]);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);
      expect(await statuses(a)).toEqual(["failed", "in_review"]);

      expect((await a.browser.post(`${a.plan}/tasks/${a.ids[1]}/retry`).expect(409)).body.errorCode).toBe("task_not_retryable");
      const other = await fx.account("owner-2@example.test");
      expect((await other.browser.post(`${a.plan}/tasks/${a.ids[0]}/retry`).expect(404)).body.errorCode).toBe("not_found");
      await t.setFlag("agents", false);
      expect((await a.browser.post(`${a.plan}/tasks/${a.ids[0]}/retry`).expect(403)).body.errorCode).toBe("team_closed");
    });
  });

  /** docs/features/plan-and-tasks.md, Tasks (plan 15, stage 7) */
  describe("the tasks list", () => {
    const list = async (a: { browser: Browser; workspaceId: string }, query = "") => (await a.browser.get(`/v1/workspaces/${a.workspaceId}/team/tasks${query}`).expect(200)).body.data as { items: Array<{ taskId: string; role: string; status: string; error: string | null; chatId: string | null; approvedAutomatically: boolean }>; needsYou: number };

    it("shows what needs you first, then what is being made, then what is done; filtered by group, role, campaign and chat", async () => {
      const a = await setUp();
      await runner().runWorkspace(a.workspaceId);
      // Two drafts in review, one waiting.
      let all = await list(a);
      expect(all.items.map((task) => task.status)).toEqual(["in_review", "in_review", "waiting"]);
      expect(all.needsYou).toBe(2);
      await a.browser.post(`/v1/workspaces/${a.workspaceId}/team/tasks/${a.ids[2]}/approve`, {}).expect(200);
      all = await list(a);
      expect(all.items.map((task) => [task.role, task.status])).toEqual([["social", "in_review"], ["designer", "waiting"], ["social", "approved"]]);
      expect((await list(a, "?group=needs_you")).items.map((task) => task.role)).toEqual(["social"]);
      expect((await list(a, "?group=done")).items.map((task) => task.role)).toEqual(["social"]);
      expect((await list(a, "?role=designer")).items.map((task) => task.status)).toEqual(["waiting"]);
      expect((await list(a, `?campaignId=${a.campaignId}`)).items).toHaveLength(3);
      const chatId = all.items[0]!.chatId!;
      expect(chatId).toEqual(expect.any(String));
      expect((await list(a, `?chatId=${chatId}`)).items).toHaveLength(3);
      expect(all.items.every((task) => task.approvedAutomatically === false)).toBe(true);
      await a.browser.get(`/v1/workspaces/${a.workspaceId}/team/tasks?group=later`).expect(400);
      // Another workspace's tasks are never in it.
      const b = await setUp(TASKS, 2_000, "owner-2@example.test");
      expect((await list(b, `?campaignId=${a.campaignId}`)).items).toEqual([]);
    });

    it("counts a task paused for what the person can end with what needs them, and one paused for a switch with what is being made", async () => {
      const a = await setUp();
      // Before anything runs: a task queued with no reason is being made, like the one that waits (a task with no reason must not fall out of every group).
      const fresh = await list(a);
      expect(fresh.items.map((task) => [task.status, task.error]).sort()).toEqual([["queued", null], ["queued", null], ["waiting", null]]);
      expect(fresh.needsYou).toBe(0);
      expect((await list(a, "?group=working")).items).toHaveLength(3);
      await setCredits(a.accountId, 0);
      await runner().runWorkspace(a.workspaceId);
      // Out of credits: the two that could start wait for the person; the one that waits for another task does not.
      const out = await list(a);
      expect(out.items.map((task) => [task.status, task.error])).toEqual([["queued", "credits_exhausted"], ["queued", "credits_exhausted"], ["waiting", null]]);
      expect(out.needsYou).toBe(2);
      expect((await list(a, "?group=needs_you")).items).toHaveLength(2);
      expect((await list(a, "?group=working")).items.map((task) => task.status)).toEqual(["waiting"]);

      // Pictures off is not the person's to end: the Designer's task stays with what is being made.
      const b = await setUp([{ role: "designer", what: "A banner", products: [], waitsFor: null }], 2_000, "owner-2@example.test");
      await t.setFlag("ai_media", false);
      await runner().runWorkspace(b.workspaceId);
      const off = await list(b);
      expect(off.items.map((task) => [task.status, task.error])).toEqual([["queued", "ai_media_closed"]]);
      expect(off.needsYou).toBe(0);
      expect((await list(b, "?group=working")).items).toHaveLength(1);
      expect((await list(b, "?group=needs_you")).items).toEqual([]);
    });
  });

  /** docs/features/team-roles.md, Auto-approve (plan 15, stage 5) */
  describe("auto-approve", () => {
    const team = (a: { workspaceId: string }) => `/v1/workspaces/${a.workspaceId}/team`;

    it("a role switched on has its drafts approved as soon as they are ready, by the same approval, marked as automatic; the others wait for a person", async () => {
      const a = await setUp();
      const role = (await a.browser.put(`${team(a)}/roles/social/auto-approve`, { on: true }).expect(200)).body.data;
      expect(role).toMatchObject({ id: "social", autoApprove: true });
      // What waited for it starts at once, in the same run, as after a person's approval.
      expect(await runner().runWorkspace(a.workspaceId)).toBe(3);
      expect(await statuses(a)).toEqual(["approved", "in_review", "approved"]);
      const post = await t.prisma.campaignTask.findUniqueOrThrow({ where: { id: a.ids[0]! } });
      expect(post).toMatchObject({ status: "approved", approvedAutomatically: true });
      expect(await t.prisma.campaignTask.count({ where: { approvedAutomatically: true } })).toBe(2);
      // Audited.
      expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "team.auto_approve_changed" } })).toMatchObject({ before: { role: "social", on: false }, after: expect.objectContaining({ role: "social", on: true }) });
    });

    it("the Social manager's approved posts go on the calendar by themselves once the campaign is created", async () => {
      const a = await setUp([{ role: "social", what: "Three posts announcing it", products: [], waitsFor: null }]);
      await a.browser.put(`${team(a)}/roles/social/auto-approve`, { on: true }).expect(200);
      await runner().runWorkspace(a.workspaceId);
      expect(await statuses(a)).toEqual(["approved"]);
      // With nobody's clock to plan on: 9:00 tomorrow in Egypt.
      expect(await t.prisma.post.findMany({ where: { campaignId: a.campaignId }, select: { scheduledAt: true } })).toEqual([{ scheduledAt: new Date("2026-01-06T07:00:00.000Z") }]);
    });

    it("is switched by the owner and admins, never for the Product designer or the Team chat, and switched off a person approves again", async () => {
      const a = await setUp();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      expect((await member.browser.put(`${team(a)}/roles/social/auto-approve`, { on: true }).expect(403)).body.errorCode).toBe("forbidden");
      await a.browser.put(`${team(a)}/roles/product/auto-approve`, { on: true }).expect(404);
      await a.browser.put(`${team(a)}/roles/chat/auto-approve`, { on: true }).expect(404);
      await a.browser.put(`${team(a)}/roles/social/auto-approve`, { on: "yes" }).expect(400);
      const roles = (await member.browser.get(team(a)).expect(200)).body.data.roles as Array<{ id: string; autoApprove: boolean | null }>;
      expect(Object.fromEntries(roles.map((role) => [role.id, role.autoApprove]))).toEqual({ social: false, designer: false, video: null, product: null, store: false, web: false });
      await a.browser.put(`${team(a)}/roles/social/auto-approve`, { on: true }).expect(200);
      await a.browser.put(`${team(a)}/roles/social/auto-approve`, { on: false }).expect(200);
      await runner().runWorkspace(a.workspaceId);
      expect(await statuses(a)).toEqual(["in_review", "waiting", "in_review"]);
      expect(await t.prisma.auditEvent.count({ where: { action: "team.auto_approve_changed" } })).toBe(2);
    });
  });

  describe("staff", () => {
    it("see the numbers and the tasks that need someone, never a task's text", async () => {
      const a = await setUp([
        // The posts have their pictures planned, so the banner stays a piece of work of its own (picturesAfterPosts).
        { role: "social", what: "A secret page", products: [], waitsFor: null },
        { role: "designer", what: "Pictures for them", products: [], waitsFor: 1 },
        { role: "designer", what: "A banner +failed", products: [], waitsFor: null },
      ]);
      await runner().runWorkspace(a.workspaceId);
      const data = (await admin.get("/v1/admin/team-tasks").expect(200)).body.data;
      const count = (status: string) => data.byStatus.find((row: { status: string }) => row.status === status).tasks;
      expect(data.byStatus).toHaveLength(8);
      expect([count("failed"), count("in_review"), count("waiting"), count("queued")]).toEqual([1, 1, 1, 0]);
      expect(data).toMatchObject({ stuck: 0, stuckMinutes: TASK_STUCK_MINUTES });
      expect(data.byRole.map((row: { role: string; tasks: number }) => [row.role, row.tasks])).toEqual([["chat", 0], ["social", 1], ["designer", 2], ["video", 0], ["product", 0], ["store", 0], ["web", 0]]);
      // Read from the AI call records: each call says which role it was for, and what kind of work it was.
      expect(data.roleDays).toBe(30);
      const social = data.byRole[1];
      const calls = await t.prisma.aiCall.findMany({ where: { role: "social" } });
      expect(calls.length).toBeGreaterThan(0);
      expect(social).toMatchObject({ team: "marketing", calls: calls.length, credits: calls.reduce((sum, call) => sum + call.credits, 0), chatCredits: 0, planCredits: 0, talkCredits: 0 });
      expect(social.taskCredits).toBe(social.credits);
      expect(social.credits).toBeGreaterThan(0);
      // A task's pictures are its role's too; no call of a task is left without a role.
      expect(await t.prisma.aiCall.count({ where: { action: { in: ["team.task", "team.design"] }, role: null } })).toBe(0);
      expect(await t.prisma.aiCall.count({ where: { role: "designer" } })).toBeGreaterThan(0);
      // Work older than the period is not counted.
      await t.prisma.aiCall.updateMany({ where: { role: "social" }, data: { createdAt: new Date(t.clock.now().getTime() - 31 * 24 * 60 * 60 * 1000) } });
      expect((await admin.get("/v1/admin/team-tasks").expect(200)).body.data.byRole[1]).toMatchObject({ calls: 0, credits: 0 });
      expect(data.attention).toEqual([expect.objectContaining({ id: a.ids[2], status: "failed", error: "failed", stuck: false, role: "designer", workspaceId: a.workspaceId, accountId: a.accountId })]);
      expect(JSON.stringify(data)).not.toContain("secret");

      const editor = await newBrowser(t);
      await t.createStaff({ username: "test-editor-1", role: "editor" });
      await editor.signIn("test-editor-1");
      await editor.get("/v1/admin/team-tasks").expect(403);
      await editor.post(`/v1/admin/team-tasks/${a.ids[0]}/retry`).expect(403);
      await a.browser.get("/v1/admin/team-tasks").expect(401);
    });

    it("a task whose run died is queued again by the sweep, a few times, then failed; one a live run holds is left alone", async () => {
      const a = await setUp([{ role: "social", what: "A page", products: [], waitsFor: null }]);
      const redis = t.app.get<Redis>(REDIS, { strict: false });
      const lock = `team-tasks:${a.workspaceId}`;
      /** The worker died while the task was working. */
      const die = () => t.prisma.campaignTask.update({ where: { id: a.ids[0]! }, data: { status: "working", startedAt: t.clock.now() } });

      // A run is alive: its lock is there, and its task is not touched.
      await die();
      await redis.set(lock, "a-run", "PX", 60_000);
      expect(await runner().recoverLost()).toBe(0);
      expect(await statuses(a)).toEqual(["working"]);

      // The lock is gone with the worker: the sweep queues the task again and wakes the workspace.
      await redis.del(lock);
      await queue().drain();
      await runner().sweep();
      expect(await statuses(a)).toEqual(["queued"]);
      expect(await woken()).toEqual([a.workspaceId]);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(1);
      expect(await statuses(a)).toEqual(["in_review"]);
      // A run that ended lets go of its workspace.
      expect(await redis.exists(lock)).toBe(0);

      // A task that keeps losing its run stops: twice more by itself, then failed.
      await die();
      expect(await runner().recoverLost()).toBe(1);
      await die();
      expect(await runner().recoverLost()).toBe(0);
      expect((await plan(a))[0]).toMatchObject({ status: "failed", error: "failed" });
    });

    it("run a failed or stuck task again, and cancel one with what waits for it; both audited", async () => {
      const a = await setUp([
        { role: "social", what: "A page", products: [], waitsFor: null },
        { role: "designer", what: "Pictures for it", products: [], waitsFor: 1 },
        { role: "designer", what: "A banner +failed", products: [], waitsFor: null },
      ]);
      // The worker died while the first task was working.
      await t.prisma.campaignTask.update({ where: { id: a.ids[0]! }, data: { status: "working", startedAt: t.clock.now() } });
      await runner().runWorkspace(a.workspaceId);
      expect(await statuses(a)).toEqual(["working", "waiting", "failed"]);
      expect((await admin.post(`/v1/admin/team-tasks/${a.ids[0]}/retry`).expect(409)).body.errorCode).toBe("task_not_retryable");

      t.clock.advance((TASK_STUCK_MINUTES + 1) * 60_000);
      const stuck = (await admin.get("/v1/admin/team-tasks").expect(200)).body.data;
      expect(stuck.stuck).toBe(1);
      expect(stuck.attention.map((task: { id: string; stuck: boolean }) => [task.id, task.stuck]).sort()).toEqual([[a.ids[0], true], [a.ids[2], false]].sort());

      await queue().drain();
      const retried = (await admin.post(`/v1/admin/team-tasks/${a.ids[0]}/retry`).expect(200)).body.data;
      expect(retried.stuck).toBe(0);
      expect(await woken()).toEqual([a.workspaceId]);
      expect(await statuses(a)).toEqual(["queued", "waiting", "failed"]);

      await admin.post(`/v1/admin/team-tasks/${a.ids[0]}/cancel`).expect(200);
      expect(await statuses(a)).toEqual(["cancelled", "cancelled", "failed"]);
      expect((await admin.post(`/v1/admin/team-tasks/${a.ids[0]}/cancel`).expect(409)).body.errorCode).toBe("task_not_cancellable");
      await admin.post("/v1/admin/team-tasks/8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d/cancel").expect(404);
      expect(await runner().runWorkspace(a.workspaceId)).toBe(0);

      const events = await t.prisma.auditEvent.findMany({ where: { action: { in: ["task.retried", "task.cancelled"] } }, orderBy: { occurredAt: "asc" } });
      expect(events.map((event) => [event.action, event.targetType, event.targetId, event.before, event.after])).toEqual([
        ["task.retried", "campaign_task", a.ids[0], { status: "working" }, { status: "queued", workspaceId: a.workspaceId, role: "social" }],
        ["task.cancelled", "campaign_task", a.ids[0], { status: "queued" }, { status: "cancelled", workspaceId: a.workspaceId, role: "social" }],
      ]);
    });

    it("a draft that comes back after staff took the task back is dropped", async () => {
      const a = await setUp([{ role: "social", what: "A page", products: [], waitsFor: null }]);
      const run = runner().runWorkspace(a.workspaceId);
      // Not reachable in real time: the run above is on its way while staff cancel.
      await admin.post(`/v1/admin/team-tasks/${a.ids[0]}/cancel`).expect(200);
      await run;
      expect(await statuses(a)).toEqual(["cancelled"]);
      expect(await t.prisma.taskDraft.count()).toBe(0);
    });
  });
});

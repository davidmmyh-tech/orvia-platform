import type { SimulatedSocialProvider } from "@/infra/providers/social/adapters/simulated-social.adapter";
import { SOCIAL_PROVIDER } from "@/infra/providers/social/social.port";
import { AppException } from "@/common/errors/app-exception";
import { AiRunner } from "@/modules/core/ai/ai.module";
import { PostPublisher, SocialAnalytics } from "@/modules/core/social/social.module";
import { TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startCampaign } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const TASKS = [
  { role: "copywriter", what: "A landing page for the gift sets", products: ["Classic tote"], waitsFor: null },
  { role: "social", what: "Three posts announcing it", products: [], waitsFor: null },
];

/** docs/features/billing/renewing-lines.md (a locked workspace: read, not changed; nothing runs in it) */
describe("A locked workspace (integration)", () => {
  let t: TestApp;
  let admin: Browser;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    for (const flag of ["ai_chat", "agents", "ai_media", "social_publishing"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    simulator().published.length = 0;
  });

  afterAll(() => t.app.close());

  const simulator = () => t.app.get<SimulatedSocialProvider>(SOCIAL_PROVIDER, { strict: false });
  const lock = (workspaceId: string) => t.prisma.workspace.update({ where: { id: workspaceId }, data: { lockedAt: t.clock.now() } });
  const unlock = (workspaceId: string) => t.prisma.workspace.update({ where: { id: workspaceId }, data: { lockedAt: null } });
  const balance = async (accountId: string) => (await t.prisma.creditBalance.findUniqueOrThrow({ where: { accountId } })).monthly;

  /** A prepared workspace with credits and a campaign whose plan is approved: two tasks queued. */
  async function setUp() {
    const a = await fx.account("owner-1@example.test");
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 2_000 }, storageMb: { unlimited: true } } } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 2_000, packs: 0, allowance: 2_000, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    await prepareWorkspace(t, a.browser, workspaceId);
    const { campaignId } = await startCampaign(a.browser, workspaceId, "Winter launch, push the gift sets");
    const campaign = `/v1/workspaces/${workspaceId}/campaigns/${campaignId}`;
    await a.browser.put(`${campaign}/summary`, { summary: JSON.stringify({ tasks: TASKS }) }).expect(200);
    await a.browser.post(`${campaign}/plan`).expect(200);
    await a.browser.put(`${campaign}/summary`, { summary: "Gift sets first, free delivery in December" }).expect(200);
    await a.browser.post(`${campaign}/plan/approve`).expect(200);
    return { ...a, workspaceId, campaignId, campaign, workspace: `/v1/workspaces/${workspaceId}` };
  }
  const statuses = async (a: { browser: Browser; campaign: string }) => ((await a.browser.get(`${a.campaign}/plan`).expect(200)).body.data.tasks as { status: string }[]).map((task) => task.status);

  it("is read but not changed: every change answers workspace_locked, for the owner and a member alike", async () => {
    const a = await setUp();
    const m = await fx.member(a.accountId, [a.workspaceId]);
    await lock(a.workspaceId);
    const refused = async (response: PromiseLike<{ status: number; body: { errorCode?: string } }>) => {
      const { status, body } = await response;
      expect({ status, errorCode: body.errorCode }).toEqual({ status: 403, errorCode: "workspace_locked" });
    };

    // Reading still works.
    await a.browser.get(`${a.workspace}/brief`).expect(200);
    await a.browser.get(`${a.workspace}/team`).expect(200);
    await a.browser.get(`${a.campaign}/plan`).expect(200);
    await m.browser.get(`${a.workspace}/campaigns`).expect(200);
    await a.browser.get(`${a.workspace}/files`).expect(200);

    // Changing does not, whatever the body: the refusal comes before the request is read.
    await refused(a.browser.patch(a.workspace, { name: "Renamed" }));
    await refused(a.browser.put(`${a.workspace}/brief/business`, {}));
    await refused(a.browser.patch(`${a.workspace}/store/site`, { template: "essential", version: 1, changes: {} }));
    await refused(a.browser.post(`${a.workspace}/campaigns`, { goal: "Another campaign" }));
    await refused(a.browser.put(`${a.campaign}/summary`, { summary: "Changed" }));
    await refused(a.browser.post(`${a.campaign}/plan`));
    await refused(a.browser.post(`${a.workspace}/social/accounts/facebook/connect`));
    await refused(a.browser.post(`${a.workspace}/analytics/refresh`));
    await refused(m.browser.post(`${a.workspace}/campaigns`, { goal: "Another campaign" }));
    expect((await t.prisma.workspace.findUniqueOrThrow({ where: { id: a.workspaceId } })).name).not.toBe("Renamed");

    // Taking away for good stays open: a channel's account (none here), and the workspace itself.
    expect((await a.browser.delete(`${a.workspace}/social/accounts/facebook`)).status).toBe(404);
    const second = (await a.browser.post(`/v1/accounts/${a.accountId}/workspaces`, { name: "Second shop" }).expect(201)).body.data;
    await a.browser.patch(`/v1/workspaces/${second.id}`, { name: "Second shop, renamed" }).expect(200);
    await a.browser.delete(a.workspace).expect(204);
    expect(await t.prisma.workspace.count({ where: { id: a.workspaceId } })).toBe(0);
  });

  it("its queued tasks wait and spend nothing; they run once it is unlocked", async () => {
    const a = await setUp();
    const runner = t.app.get(TaskRunner, { strict: false });
    const before = await balance(a.accountId);
    await lock(a.workspaceId);

    expect(await runner.sweep()).toBe(0);
    expect(await runner.runWorkspace(a.workspaceId)).toBe(0);
    expect(await statuses(a)).toEqual(["queued", "queued"]);
    expect(await balance(a.accountId)).toBe(before);

    await unlock(a.workspaceId);
    expect(await runner.sweep()).toBe(1);
    expect(await runner.runWorkspace(a.workspaceId)).toBe(2);
    expect(await statuses(a)).toEqual(["in_review", "in_review"]);
    expect(await balance(a.accountId)).toBeLessThan(before);
  });

  it("no AI action starts there, whoever asks: nothing is held and nothing is sent", async () => {
    const a = await setUp();
    const before = await balance(a.accountId);
    const held = () => t.prisma.creditEntry.count({ where: { accountId: a.accountId, kind: "held" } });
    const heldBefore = await held();
    await lock(a.workspaceId);
    const action = { accountId: a.accountId, workspaceId: a.workspaceId, action: "chat.reply", turns: [{ role: "user" as const, content: "hello" }], maxOutputTokens: 50 };
    const error: unknown = await t.app
      .get(AiRunner, { strict: false })
      .start(action)
      .then(
        () => null,
        (thrown: unknown) => thrown,
      );
    expect(error).toBeInstanceOf(AppException);
    expect(error).toMatchObject({ errorCode: "workspace_locked" });
    expect(await balance(a.accountId)).toBe(before);
    expect(await held()).toBe(heldBefore);
  });

  it("its due posts are not published and its channels are not read; both resume once it is unlocked", async () => {
    const a = await fx.account("owner-1@example.test");
    const workspaceId = a.workspaces[0]!.id;
    const social = `/v1/workspaces/${workspaceId}/social/accounts`;
    await a.browser.post(`${social}/facebook/connect`).expect(200);
    await a.browser.get(`${social}/facebook/connection`).expect(200);
    await a.browser.post(`${social}/facebook/connection/choose`, { optionId: "page-1" }).expect(200);
    const now = t.clock.now();
    const campaign = await t.prisma.campaign.create({ data: { workspaceId, goal: "Sell the winter gift sets", title: "Sell the winter gift sets", createdAt: now, updatedAt: now } });
    const post = await t.prisma.post.create({ data: { workspaceId, campaignId: campaign.id, position: 0, channel: "facebook", caption: "Gift sets are back", callToAction: "Shop now", hashtags: ["gifts"], scheduledAt: new Date(now.getTime() - 60_000), createdAt: now, updatedAt: now } });
    const publisher = t.app.get(PostPublisher, { strict: false });
    const analytics = t.app.get(SocialAnalytics, { strict: false });

    await lock(workspaceId);
    expect(await publisher.sweep()).toEqual({ missed: 0, sent: 0, checked: 0 });
    expect(simulator().published).toHaveLength(0);
    expect((await t.prisma.post.findUniqueOrThrow({ where: { id: post.id } })).publishState).toBe("scheduled");
    expect(await analytics.sweep()).toEqual({ histories: 0, reads: 0, audiences: 0 });
    // A person cannot send it either, and neither can staff.
    expect((await a.browser.post(`/v1/workspaces/${workspaceId}/posts/${post.id}/publish`).expect(403)).body.errorCode).toBe("workspace_locked");
    await t.prisma.post.update({ where: { id: post.id }, data: { publishState: "failed", publishReason: "no_account" } });
    expect((await admin.post(`/v1/admin/social/posts/${post.id}/retry`).expect(403)).body.errorCode).toBe("workspace_locked");
    expect((await t.prisma.post.findUniqueOrThrow({ where: { id: post.id } })).publishState).toBe("failed");
    await t.prisma.post.update({ where: { id: post.id }, data: { publishState: "scheduled", publishReason: null } });

    await unlock(workspaceId);
    expect(await publisher.sweep()).toEqual({ missed: 0, sent: 1, checked: 0 });
    expect(simulator().published).toHaveLength(1);
    const read = await analytics.sweep();
    expect(read.histories + read.reads + read.audiences).toBeGreaterThan(0);
  });
});

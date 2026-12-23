import sharp from "sharp";
import { RETENTION_RULES, type RegisteredRule } from "@/infra/retention/retention-rule";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { SupportConversations } from "@/modules/core/support/support.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY = 24 * 60 * 60 * 1000;
const NEVER = { days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), []])) };
const ALWAYS = { days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [{ from: "00:00", to: "23:59" }]])) };

/** docs/features/support-chat.md */
describe("Support chat (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;
  let support: Browser;
  let support2: Browser;
  let editor: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("support_chat", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    await t.createStaff({ username: "test-support-1", role: "support" });
    await t.createStaff({ username: "test-support-2", role: "support" });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    [admin, support, support2, editor] = await Promise.all([newBrowser(t), newBrowser(t), newBrowser(t), newBrowser(t)]);
    await admin.signIn("test-admin-1");
    await support.signIn("test-support-1");
    await support2.signIn("test-support-2");
    await editor.signIn("test-editor-1");
  });
  afterAll(() => t.app.close());

  const photo = () => sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 40, g: 40, b: 200 } } }).png().toBuffer();
  const audits = (action: string) => t.prisma.auditEvent.count({ where: { action } });
  const repliedEmails = async () => (await t.emails()).filter((email) => email.template === "support_replied");
  const staffIdOf = async (username: string) => (await t.prisma.staffUser.findUniqueOrThrow({ where: { username } })).id;

  it("a user asks from a workspace with a picture; support takes it, notes and answers; the user reads it and staff close it", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    expect((await a.browser.get("/v1/support").expect(200)).body.data).toMatchObject({ open: expect.any(Boolean), timeZone: "Africa/Cairo", current: null, earlier: [] });

    // The first line keeps where they were: the workspace and the page's path, never its query.
    const first = (await a.browser.upload("/v1/support/lines", { body: "My store will not publish.", workspaceId, page: `/w/${workspaceId}/website?tab=publish#token=secret` }).expect(201)).body.data;
    expect(first).toMatchObject({ status: "waiting_on_staff", unread: false, lines: [{ author: "user", body: "My store will not publish.", pictureId: null, staffName: null }] });
    t.clock.advance(1000);
    const withPicture = (await a.browser.upload("/v1/support/lines", { workspaceId }, { bytes: await photo(), name: "error.png", type: "image/png" }).expect(201)).body.data;
    const pictureId = withPicture.lines[1].pictureId as string;
    expect(pictureId).toEqual(expect.any(String));
    // The picture is the workspace's, never listed among its files.
    expect((await a.browser.get(`/v1/workspaces/${workspaceId}/files`).expect(200)).body.data.items).toEqual([]);
    await a.browser.get(`/v1/support/pictures/${pictureId}`).expect(200);

    // Staff see it unassigned, with who wrote and from where.
    const list = (await support.get("/v1/admin/support/conversations?filter=unassigned").expect(200)).body.data;
    expect(list.items).toEqual([expect.objectContaining({ id: first.id, status: "waiting_on_staff", userName: "Test Owner", workspaceName: "Test Business 1", staff: null })]);
    const opened = (await support.get(`/v1/admin/support/conversations/${first.id}`).expect(200)).body.data;
    expect(opened.context).toMatchObject({ userEmail: "owner-1@example.test", accountId: a.accountId, plan: null, workspaceName: "Test Business 1", page: `/w/${workspaceId}/website`, workspaces: [{ id: workspaceId, name: "Test Business 1" }] });
    await support.get(`/v1/admin/support/pictures/${pictureId}?variant=thumbnail`).expect(200);

    // Taken by one: the other can neither take it nor answer it, but may add a note.
    await support.post(`/v1/admin/support/conversations/${first.id}/take`).expect(200);
    expect((await support2.post(`/v1/admin/support/conversations/${first.id}/take`).expect(409)).body.errorCode).toBe("support_taken");
    expect((await support2.upload(`/v1/admin/support/conversations/${first.id}/lines`, { body: "I can help." }).expect(409)).body.errorCode).toBe("support_taken");
    await support2.upload(`/v1/admin/support/conversations/${first.id}/lines`, { body: "Their policies are empty.", internal: "true" }).expect(201);
    expect((await support.get("/v1/admin/support/conversations?filter=mine").expect(200)).body.data.items).toHaveLength(1);

    // The user never sees the note.
    expect((await a.browser.get(`/v1/support/conversations/${first.id}`).expect(200)).body.data.lines).toHaveLength(2);

    t.clock.advance(60_000);
    const answered = (await support.upload(`/v1/admin/support/conversations/${first.id}/lines`, { body: "Fill in your store's four policies, then publish." }).expect(201)).body.data;
    expect(answered).toMatchObject({ status: "waiting_on_merchant", staff: { name: expect.any(String) } });
    const mine = (await a.browser.get("/v1/support").expect(200)).body.data;
    expect(mine.current).toMatchObject({ id: first.id, status: "waiting_on_merchant", unread: true });
    expect(mine.current.lines.at(-1)).toMatchObject({ author: "staff", body: "Fill in your store's four policies, then publish.", staffName: expect.any(String) });
    // No dashboard open (no socket in this test): the user is emailed that an answer waits, never its words.
    expect(await repliedEmails()).toEqual([{ template: "support_replied", to: "owner-1@example.test", locale: "en", params: { name: "Test Owner", link: expect.stringMatching(/\/support$/) } }]);

    await a.browser.post(`/v1/support/conversations/${first.id}/read`).expect(204);
    expect((await a.browser.get(`/v1/support/conversations/${first.id}`).expect(200)).body.data.unread).toBe(false);

    // The user's reply gives it back to staff, still with whoever had it.
    await a.browser.upload("/v1/support/lines", { body: "Done, thank you.", workspaceId }).expect(201);
    expect((await support.get(`/v1/admin/support/conversations/${first.id}`).expect(200)).body.data).toMatchObject({ status: "waiting_on_staff", staff: { id: await staffIdOf("test-support-1") } });

    await support.post(`/v1/admin/support/conversations/${first.id}/close`).expect(200);
    expect((await support.upload(`/v1/admin/support/conversations/${first.id}/lines`, { body: "One more thing." }).expect(409)).body.errorCode).toBe("support_conversation_closed");
    const after = (await a.browser.get("/v1/support").expect(200)).body.data;
    expect(after).toMatchObject({ current: null, earlier: [{ id: first.id, firstLine: "My store will not publish." }] });

    // Writing again starts a new conversation.
    const second = (await a.browser.upload("/v1/support/lines", { body: "Another question.", workspaceId }).expect(201)).body.data;
    expect(second.id).not.toBe(first.id);

    expect(await audits("support.taken")).toBe(1);
    expect(await audits("support.noted")).toBe(1);
    expect(await audits("support.replied")).toBe(1);
    expect(await audits("support.closed")).toBe(1);
    // Ids only: the words are never in the audit.
    const events = await t.prisma.auditEvent.findMany({ where: { action: { startsWith: "support." } } });
    expect(JSON.stringify(events)).not.toContain("policies");
  });

  it("emails at most once an hour per conversation, and answers the first reply even with nobody assigned", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const c = (await a.browser.upload("/v1/support/lines", { body: "Hello?", workspaceId }).expect(201)).body.data;
    // A reply with nobody assigned takes it.
    expect((await support.upload(`/v1/admin/support/conversations/${c.id}/lines`, { body: "Hi, how can we help?" }).expect(201)).body.data.staff).toMatchObject({ id: await staffIdOf("test-support-1") });
    t.clock.advance(10 * 60_000);
    await support.upload(`/v1/admin/support/conversations/${c.id}/lines`, { body: "Are you still there?" }).expect(201);
    expect(await repliedEmails()).toHaveLength(1);
    t.clock.advance(60 * 60_000);
    await support.upload(`/v1/admin/support/conversations/${c.id}/lines`, { body: "We will close this soon." }).expect(201);
    expect(await repliedEmails()).toHaveLength(2);
  });

  it("an admin gives a conversation to someone, sets the hours and reads the numbers; support reads the hours only; editors and users are refused", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const c = (await a.browser.upload("/v1/support/lines", { body: "Hello", workspaceId: a.workspaces[0]!.id }).expect(201)).body.data;
    const to = await staffIdOf("test-support-2");

    expect((await admin.get("/v1/admin/support/staff").expect(200)).body.data.map((s: { id: string }) => s.id)).toEqual(expect.arrayContaining([to, await staffIdOf("test-admin-1")]));
    await support.post(`/v1/admin/support/conversations/${c.id}/assign`, { staffId: to }).expect(403);
    expect((await admin.post(`/v1/admin/support/conversations/${c.id}/assign`, { staffId: await staffIdOf("test-editor-1") }).expect(400)).body.errorCode).toBe("validation_failed");
    expect((await admin.post(`/v1/admin/support/conversations/${c.id}/assign`, { staffId: to }).expect(200)).body.data.staff).toMatchObject({ id: to });
    expect(await audits("support.assigned")).toBe(1);

    expect((await support.get("/v1/admin/support/hours").expect(200)).body.data).toMatchObject({ timeZone: "Africa/Cairo" });
    await support.put("/v1/admin/support/hours", { hours: NEVER }).expect(403);
    expect((await admin.put("/v1/admin/support/hours", { hours: { days: { "0": [{ from: "18:00", to: "10:00" }] } } }).expect(400)).body.errorCode).toBe("validation_failed");
    await admin.put("/v1/admin/support/hours", { hours: NEVER }).expect(200);
    expect(await audits("support.hours_changed")).toBe(1);
    // Outside the hours the panel says so, and still takes the message.
    expect((await a.browser.get("/v1/support").expect(200)).body.data).toMatchObject({ open: false, opensAt: null, hours: NEVER });
    await a.browser.upload("/v1/support/lines", { body: "Anyone?", workspaceId: a.workspaces[0]!.id }).expect(201);
    await admin.put("/v1/admin/support/hours", { hours: ALWAYS }).expect(200);
    expect((await a.browser.get("/v1/support").expect(200)).body.data.open).toBe(true);

    expect((await support.get("/v1/admin/support/summary").expect(200)).body.data).toEqual({ waitingOnStaff: 1, unassigned: 0, waitingOnMerchant: 0, oldestWaitingSince: expect.any(String), medianFirstReplyMinutes: null });

    // An editor reaches none of it; support reaches nothing else of the admin, but who they are.
    await editor.get("/v1/admin/support/conversations").expect(403);
    await support.get("/v1/admin/flags").expect(403);
    await support.get("/v1/admin/content/entries").expect(403);
    expect((await support.get("/v1/admin/auth/staff/me").expect(200)).body.data).toMatchObject({ role: "support" });
    await support.post("/v1/admin/realtime/ticket").expect(200);
    await editor.post("/v1/admin/realtime/ticket").expect(403);
    // A customer is no staff member.
    await a.browser.get("/v1/admin/support/conversations").expect(401);
  });

  it("a user sees only their own conversations, and writes only from a workspace they can open", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const b = await fx.account("owner-2@example.test", ["Test Business 2"]);
    const c = (await a.browser.upload("/v1/support/lines", { body: "Mine", workspaceId: a.workspaces[0]!.id }).expect(201)).body.data;
    expect((await b.browser.get(`/v1/support/conversations/${c.id}`).expect(404)).body.errorCode).toBe("support_conversation_not_found");
    await b.browser.post(`/v1/support/conversations/${c.id}/read`).expect(404);
    expect((await b.browser.upload("/v1/support/lines", { body: "Theirs", workspaceId: a.workspaces[0]!.id }).expect(404)).body.errorCode).toBe("not_found");
    expect((await a.browser.upload("/v1/support/lines", { workspaceId: a.workspaces[0]!.id }).expect(400)).body.errorCode).toBe("validation_failed");
    expect((await a.browser.upload("/v1/support/lines", { body: "x".repeat(2001), workspaceId: a.workspaces[0]!.id }).expect(400)).body.errorCode).toBe("validation_failed");
  });

  it("with the flag off the user's side is closed and staff still read; nothing is lost", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const c = (await a.browser.upload("/v1/support/lines", { body: "Before", workspaceId: a.workspaces[0]!.id }).expect(201)).body.data;
    await t.setFlag("support_chat", false);
    expect((await a.browser.get("/v1/support").expect(403)).body.errorCode).toBe("support_closed");
    expect((await a.browser.upload("/v1/support/lines", { body: "After", workspaceId: a.workspaces[0]!.id }).expect(403)).body.errorCode).toBe("support_closed");
    expect((await support.get("/v1/admin/support/conversations").expect(200)).body.data.items).toHaveLength(1);
    expect((await support.upload(`/v1/admin/support/conversations/${c.id}/lines`, { body: "Hello" }).expect(403)).body.errorCode).toBe("support_closed");
    await t.setFlag("support_chat", true);
    expect((await a.browser.get("/v1/support").expect(200)).body.data.current.lines).toHaveLength(1);
  });

  it("closes what waited on the user 7 days, and deletes a conversation 90 days after it closed", async () => {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const c = (await a.browser.upload("/v1/support/lines", { body: "Help", workspaceId: a.workspaces[0]!.id }).expect(201)).body.data;
    await support.upload(`/v1/admin/support/conversations/${c.id}/lines`, { body: "What do you see?" }).expect(201);
    const sweep = t.app.get(SupportConversations, { strict: false });

    t.clock.advance(6 * DAY);
    expect(await sweep.closeUnanswered()).toBe(0);
    t.clock.advance(DAY);
    expect(await sweep.closeUnanswered()).toBe(1);
    expect(await t.prisma.supportConversation.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ status: "closed", closedReason: "no_reply" });

    const rule = t.app.get<RegisteredRule[]>(RETENTION_RULES, { strict: false }).find((r) => r.id === "support.conversations")!;
    const runner = t.app.get(RetentionRunner, { strict: false });
    t.clock.advance(89 * DAY);
    await runner.run(rule, { mode: "live" });
    expect(await t.prisma.supportConversation.count()).toBe(1);
    t.clock.advance(2 * DAY);
    await runner.run(rule, { mode: "live" });
    expect(await t.prisma.supportConversation.count()).toBe(0);
    expect(await t.prisma.supportLine.count()).toBe(0);
  });
});

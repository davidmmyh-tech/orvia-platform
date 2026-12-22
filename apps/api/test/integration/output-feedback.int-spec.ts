import { RetentionRunner } from "@/infra/retention/retention-runner";
import { aiRules } from "@/modules/core/ai/ai.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace, startChat } from "./chat-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };

/** docs/features/output-feedback.md */
describe("Feedback on outputs (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });
  let admin: Browser;
  let editor: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setFlag("ai_chat", true);
    await t.setFlag("ai_feedback", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
  });

  afterAll(() => t.app.close());

  /** An account with credits, and one chat reply in its first workspace. */
  async function withReply(ownerEmail = "owner-1@example.test", content = "Ideas for spring?") {
    const a = await fx.account(ownerEmail);
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: 100 } } } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 100, packs: 0, allowance: 100, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY_MS), updatedAt: now } });
    const workspaceId = a.workspaces[0]!.id;
    const chat = `/v1/workspaces/${workspaceId}/chat/conversations`;
    await prepareWorkspace(t, a.browser, workspaceId);
    const conversation = await startChat(a.browser, workspaceId, { content });
    await a.browser.post(`${chat}/${conversation.id}/reply`).buffer(true).expect(200);
    const reply = await t.prisma.chatMessage.findFirstOrThrow({ where: { conversationId: conversation.id, role: "assistant" } });
    const asked = await t.prisma.chatMessage.findFirstOrThrow({ where: { conversationId: conversation.id, role: "user" } });
    return { ...a, workspaceId, chat, conversationId: conversation.id, campaignId: conversation.campaignId, reply, asked, feedback: `/v1/workspaces/${workspaceId}/feedback/chat_reply/${reply.id}` };
  }

  const rows = () => t.prisma.outputFeedback.findMany({ orderBy: { createdAt: "asc" } });
  const audits = (action: string) => t.prisma.auditEvent.findMany({ where: { action } });

  describe("a person in the workspace", () => {
    it("rates a reply in one tap; the model, provider, action and credits are copied; the rating can be changed", async () => {
      const a = await withReply();
      expect((await a.browser.put(a.feedback, { rating: "good" }).expect(200)).body.data).toEqual({ rating: "good", reportReason: null, notes: null });
      expect(await rows()).toEqual([
        expect.objectContaining({ workspaceId: a.workspaceId, outputKind: "chat_reply", outputId: a.reply.id, action: "chat", model: "simulated-chat", provider: "simulated", credits: a.reply.credits, rating: "good", status: "new", createdById: a.owner.id }),
      ]);
      // The conversation shows the reader their own rating.
      const detail = (await a.browser.get(`${a.chat}/${a.conversationId}`).expect(200)).body.data;
      expect(detail.messages.map((m: { feedback: unknown }) => m.feedback)).toEqual([null, { rating: "good", reportReason: null, notes: null }]);

      t.clock.advance(60_000);
      await a.browser.put(a.feedback, { rating: "not_good" }).expect(200);
      const [changed, ...others] = await rows();
      expect(others).toEqual([]);
      expect(changed).toMatchObject({ rating: "not_good", reportReason: null });
      expect(changed!.updatedAt.getTime()).toBe(changed!.createdAt.getTime() + 60_000);
    });

    it("reports a reply with a reason and optional notes; a report needs a reason and a not-good rating", async () => {
      const a = await withReply();
      expect((await a.browser.put(a.feedback, { rating: "not_good", reportReason: "wrong_facts", notes: "  The price is not ours.  " }).expect(200)).body.data).toEqual({ rating: "not_good", reportReason: "wrong_facts", notes: "The price is not ours." });
      const noReason = (await a.browser.put(a.feedback, { rating: "not_good", notes: "Wrong." }).expect(400)).body;
      expect(noReason).toMatchObject({ errorCode: "validation_failed", details: [{ field: "notes", rule: "needs_reason" }] });
      expect((await a.browser.put(a.feedback, { rating: "good", reportReason: "unsafe" }).expect(400)).body.details).toEqual([{ field: "reportReason", rule: "only_with_not_good" }]);
      expect((await a.browser.put(a.feedback, { rating: "not_good", reportReason: "other", notes: "x".repeat(1001) }).expect(400)).body.details).toEqual([{ field: "notes", rule: "too_long" }]);
      expect((await a.browser.put(a.feedback, { rating: "great" }).expect(400)).body.errorCode).toBe("validation_failed");
      // Turning it good drops the report.
      await a.browser.put(a.feedback, { rating: "good" }).expect(200);
      expect((await rows())[0]).toMatchObject({ rating: "good", reportReason: null, notes: null });
    });

    it("each person has their own item on the same reply, and sees only their own", async () => {
      const a = await withReply();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      await a.browser.put(a.feedback, { rating: "good" }).expect(200);
      await member.browser.put(a.feedback, { rating: "not_good", reportReason: "off_brand" }).expect(200);
      expect((await rows()).map((row) => [row.createdById, row.rating])).toEqual([
        [a.owner.id, "good"],
        [member.userId, "not_good"],
      ]);
      const seen = (await member.browser.get(`${a.chat}/${a.conversationId}`).expect(200)).body.data.messages[1].feedback;
      expect(seen).toEqual({ rating: "not_good", reportReason: "off_brand", notes: null });
    });

    it("cannot rate a reply of another account, a message a person wrote, or a reply that failed", async () => {
      const a = await withReply();
      const b = await withReply("owner-2@example.test");
      // Another account's reply through one's own workspace, and another account's workspace.
      expect((await a.browser.put(`/v1/workspaces/${a.workspaceId}/feedback/chat_reply/${b.reply.id}`, { rating: "good" }).expect(404)).body.errorCode).toBe("not_found");
      await a.browser.put(b.feedback, { rating: "good" }).expect(404);
      // A member without access to the workspace.
      const outsider = await fx.member(a.accountId, [a.workspaces[1]!.id]);
      await outsider.browser.put(a.feedback, { rating: "good" }).expect(404);
      await a.browser.put(`/v1/workspaces/${a.workspaceId}/feedback/chat_reply/${a.asked.id}`, { rating: "good" }).expect(404);
      await t.prisma.chatMessage.update({ where: { id: a.reply.id }, data: { status: "failed" } });
      await a.browser.put(a.feedback, { rating: "good" }).expect(404);
      expect(await rows()).toEqual([]);
    });

    it("is refused while the flag ai_feedback is off; what was given stays", async () => {
      const a = await withReply();
      await a.browser.put(a.feedback, { rating: "good" }).expect(200);
      await t.setFlag("ai_feedback", false);
      expect((await a.browser.put(a.feedback, { rating: "not_good" }).expect(403)).body.errorCode).toBe("ai_feedback_closed");
      expect((await rows())[0]).toMatchObject({ rating: "good" });
      expect((await admin.get("/v1/admin/ai-feedback").expect(200)).body.data.total).toBe(1);
    });
  });

  /** Everything else the team writes or makes, as the worker leaves it: each with the model that made it. */
  async function made(workspaceId: string) {
    const now = t.clock.now();
    const by = { model: "simulated-chat", provider: "simulated" };
    const chat = await t.prisma.roleChat.create({ data: { workspaceId, role: "copywriter", scope: "general", createdAt: now, updatedAt: now } });
    await t.prisma.roleChatMessage.create({ data: { chatId: chat.id, role: "user", content: "A line for the spring sale?", createdAt: now } });
    const talk = await t.prisma.roleChatMessage.create({ data: { chatId: chat.id, role: "assistant", content: "Spring, at last.", credits: 2, ...by, createdAt: new Date(now.getTime() + 1) } });
    const campaign = await t.prisma.campaign.create({ data: { workspaceId, goal: "Sell the spring bags", title: "Spring", createdAt: now, updatedAt: now } });
    const plan = await t.prisma.campaignPlan.create({ data: { campaignId: campaign.id, workspaceId, lines: [{ role: "social", what: "Three posts" }], credits: 4, ...by, createdAt: now } });
    const task = await t.prisma.campaignTask.create({ data: { workspaceId, campaignId: campaign.id, role: "designer", what: "Pictures for the posts", position: 0, status: "in_review", createdAt: now, updatedAt: now } });
    const draft = await t.prisma.taskDraft.create({ data: { taskId: task.id, workspaceId, version: 1, text: "### Picture: | square\nA bag in the sun", credits: 9, ...by, createdAt: now } });
    const picture = await t.prisma.taskDraftPicture.create({ data: { draftId: draft.id, workspaceId, position: 0, format: "square", prompt: "A bag in the sun", model: "simulated-image", provider: "simulated", createdAt: now } });
    const store = await t.prisma.store.create({ data: { workspaceId, slug: `test-store-${workspaceId.slice(0, 8)}`, languages: ["en"], defaultLanguage: "en", setUpAt: now, createdAt: now, updatedAt: now } });
    const product = await t.prisma.productDraft.create({ data: { storeId: store.id, words: "A canvas tote, 450 pounds", fileIds: [], status: "done", decision: "open", proposal: { title: { en: "Canvas tote" } }, credits: 3, ...by, createdAt: now, queuedAt: now, finishedAt: now } });
    const fill = await t.prisma.storeSiteFill.create({ data: { storeId: store.id, templateKey: "essential", version: 1, status: "done", filled: 4, credits: 5, ...by, createdAt: now } });
    const page = await t.prisma.storePage.create({ data: { storeId: store.id, kind: "extra", title: { en: "Winter" }, description: {}, slug: "winter", draft: {}, createdAt: now, updatedAt: now } });
    const run = await t.prisma.storePageRun.create({ data: { pageId: page.id, note: "A page for the winter sale", status: "done", credits: 6, ...by, createdAt: now } });
    const failedRun = await t.prisma.storePageRun.create({ data: { pageId: page.id, status: "failed", error: "failed", createdAt: now } });
    return { talk, plan, draft, picture, product, fill, run, failedRun };
  }

  describe("everything else the team writes or makes", () => {
    it("is rated the same way, copying what made it; staff read each with what was asked", async () => {
      const a = await withReply();
      const m = await made(a.workspaceId);
      const kinds = [
        ["role_reply", m.talk.id, { action: "team.talk", role: "copywriter", credits: 2, model: "simulated-chat" }, "A line for the spring sale?"],
        ["campaign_plan", m.plan.id, { action: "team.plan", credits: 4 }, "Sell the spring bags"],
        ["task_draft", m.draft.id, { action: "team.task", role: "designer", credits: 9 }, "Pictures for the posts"],
        ["draft_picture", m.picture.id, { action: "team.design", role: "designer", credits: null, model: "simulated-image" }, "Pictures for the posts"],
        ["product_draft", m.product.id, { action: "store.product", role: "store", credits: 3 }, "A canvas tote, 450 pounds"],
        ["site_fill", m.fill.id, { action: "site.fill", role: "web", credits: 5 }, "The whole site"],
        ["page_run", m.run.id, { action: "site.page", role: "web", credits: 6 }, "A page for the winter sale"],
      ] as const;
      for (const [kind, id, copied] of kinds) {
        const path = `/v1/workspaces/${a.workspaceId}/feedback/${kind}/${id}`;
        expect((await a.browser.put(path, { rating: "not_good", reportReason: "off_brand" }).expect(200)).body.data).toEqual({ rating: "not_good", reportReason: "off_brand", notes: null });
        expect(await t.prisma.outputFeedback.findFirstOrThrow({ where: { outputKind: kind, outputId: id } })).toMatchObject({ workspaceId: a.workspaceId, provider: "simulated", ...copied });
        // The person's own rating, for a screen that shows several.
        expect((await a.browser.get(`/v1/workspaces/${a.workspaceId}/feedback/${kind}?ids=${id},${a.reply.id}`).expect(200)).body.data.items).toEqual([{ outputId: id, rating: "not_good", reportReason: "off_brand", notes: null }]);
      }
      for (const [kind, , , asked] of kinds) {
        const item = (await admin.get(`/v1/admin/ai-feedback?kind=${kind}`).expect(200)).body.data.items[0];
        expect((await admin.get(`/v1/admin/ai-feedback/${item.id}`).expect(200)).body.data.output).toEqual(expect.objectContaining({ content: expect.any(String) }));
        expect((await admin.post(`/v1/admin/ai-feedback/${item.id}/request-view`).expect(200)).body.data.request).toContain(asked);
      }
    });

    it("is never another workspace's, never a run that made nothing, and an unknown kind is refused", async () => {
      const a = await withReply();
      const b = await withReply("owner-2@example.test");
      const m = await made(b.workspaceId);
      for (const [kind, id] of [["role_reply", m.talk.id], ["task_draft", m.draft.id], ["draft_picture", m.picture.id], ["product_draft", m.product.id], ["site_fill", m.fill.id], ["page_run", m.run.id], ["campaign_plan", m.plan.id]])
        expect((await a.browser.put(`/v1/workspaces/${a.workspaceId}/feedback/${kind}/${id}`, { rating: "good" }).expect(404)).body.errorCode).toBe("not_found");
      await b.browser.put(`/v1/workspaces/${b.workspaceId}/feedback/page_run/${m.failedRun.id}`, { rating: "good" }).expect(404);
      expect((await b.browser.put(`/v1/workspaces/${b.workspaceId}/feedback/poem/${m.run.id}`, { rating: "good" }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await b.browser.get(`/v1/workspaces/${b.workspaceId}/feedback/page_run?ids=not-an-id`).expect(400)).body.errorCode).toBe("validation_failed");
      // Another workspace's ratings are never in one's own list.
      await b.browser.put(`/v1/workspaces/${b.workspaceId}/feedback/page_run/${m.run.id}`, { rating: "good" }).expect(200);
      expect((await a.browser.get(`/v1/workspaces/${a.workspaceId}/feedback/page_run?ids=${m.run.id}`).expect(200)).body.data.items).toEqual([]);
      expect(await rows()).toHaveLength(1);
    });
  });

  describe("when things are deleted", () => {
    it("a deleted person keeps the item without the person; a deleted workspace takes its feedback", async () => {
      const a = await withReply();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      await member.browser.put(a.feedback, { rating: "not_good", reportReason: "other", notes: "Not useful." }).expect(200);
      await t.prisma.user.delete({ where: { id: member.userId } });
      const [kept] = await rows();
      expect(kept).toMatchObject({ createdById: null, rating: "not_good", notes: "Not useful." });
      expect((await admin.get(`/v1/admin/ai-feedback/${kept!.id}`).expect(200)).body.data.givenBy).toBeNull();
      await t.prisma.workspace.delete({ where: { id: a.workspaceId } });
      expect(await rows()).toEqual([]);
    });

    it("a deleted campaign leaves the feedback, without its output", async () => {
      const a = await withReply();
      await a.browser.put(a.feedback, { rating: "good" }).expect(200);
      await a.browser.delete(`/v1/workspaces/${a.workspaceId}/campaigns/${a.campaignId}`).expect(204);
      const [kept] = await rows();
      const detail = (await admin.get(`/v1/admin/ai-feedback/${kept!.id}`).expect(200)).body.data;
      expect(detail).toMatchObject({ rating: "good", output: null, model: "simulated-chat" });
      expect((await admin.post(`/v1/admin/ai-feedback/${kept!.id}/request-view`).expect(200)).body.data).toEqual({ request: null });
    });

    it("the notes are removed 12 months after the feedback; the rating and reason stay", async () => {
      const a = await withReply();
      await a.browser.put(a.feedback, { rating: "not_good", reportReason: "wrong_language", notes: "Wrong dialect." }).expect(200);
      const run = () => t.app.get(RetentionRunner, { strict: false }).run(aiRules.find((rule) => rule.id === "ai.feedback_notes")!, { mode: "live" });
      t.clock.advance(364 * DAY_MS);
      await run();
      expect((await rows())[0]).toMatchObject({ notes: "Wrong dialect." });
      t.clock.advance(2 * DAY_MS);
      await run();
      expect((await rows())[0]).toMatchObject({ notes: null, rating: "not_good", reportReason: "wrong_language" });
    });
  });

  describe("staff", () => {
    async function three() {
      const a = await withReply();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const b = await withReply("owner-2@example.test", "A caption for the launch");
      await a.browser.put(a.feedback, { rating: "good" }).expect(200);
      t.clock.advance(60_000);
      await member.browser.put(a.feedback, { rating: "not_good", reportReason: "wrong_facts", notes: "The price is invented.\nSecond line." }).expect(200);
      t.clock.advance(60_000);
      await b.browser.put(b.feedback, { rating: "not_good" }).expect(200);
      return { a, b, member };
    }
    const list = async (browser: Browser, query = "") => (await browser.get(`/v1/admin/ai-feedback${query}`).expect(200)).body.data;

    it("admins and editors list it newest first, with only the first line of the notes, and filter it", async () => {
      const { a, b } = await three();
      const all = await list(editor);
      expect(all).toMatchObject({ total: 3, page: 1, pageSize: 50 });
      expect(all.items.map((item: { rating: string; workspaceName: string; notesStart: string | null }) => [item.rating, item.workspaceName, item.notesStart])).toEqual([
        ["not_good", "Test Business 1", null],
        ["not_good", "Test Business 1", "The price is invented."],
        ["good", "Test Business 1", null],
      ]);
      expect(all.items[1]).toMatchObject({ outputKind: "chat_reply", action: "chat", model: "simulated-chat", provider: "simulated", role: null, reportReason: "wrong_facts", status: "new" });
      expect(JSON.stringify(all)).not.toContain("Second line");
      expect((await list(admin, "?rating=good")).total).toBe(1);
      expect((await list(admin, "?reportReason=wrong_facts")).total).toBe(1);
      expect((await list(admin, `?workspaceId=${b.workspaceId}`)).total).toBe(1);
      expect((await list(admin, `?workspaceId=${a.workspaceId}&rating=not_good`)).total).toBe(1);
      expect((await list(admin, "?model=other:model@1")).total).toBe(0);
      expect((await list(admin, "?action=chat&status=new")).total).toBe(3);
      const today = t.clock.now().toISOString().slice(0, 10);
      const tomorrow = new Date(t.clock.now().getTime() + DAY_MS).toISOString().slice(0, 10);
      expect((await list(admin, `?from=${today}&to=${today}`)).total).toBe(3);
      expect((await list(admin, `?from=${tomorrow}`)).total).toBe(0);
      expect((await admin.get("/v1/admin/ai-feedback?from=yesterday").expect(400)).body.errorCode).toBe("validation_failed");
    });

    it("open an item with its output and notes; showing the request is recorded each time", async () => {
      const { a } = await three();
      const item = (await list(admin, "?reportReason=wrong_facts")).items[0];
      const detail = (await editor.get(`/v1/admin/ai-feedback/${item.id}`).expect(200)).body.data;
      expect(detail).toMatchObject({
        notes: "The price is invented.\nSecond line.",
        givenBy: "Test Member",
        credits: a.reply.credits,
        output: { content: a.reply.content, status: "complete" },
        staffNote: null,
        reviewedAt: null,
        reviewedBy: null,
      });
      expect(detail).not.toHaveProperty("request");
      expect(await audits("feedback.request_viewed")).toEqual([]);
      expect((await editor.post(`/v1/admin/ai-feedback/${item.id}/request-view`).expect(200)).body.data).toEqual({ request: "Ideas for spring?" });
      await admin.post(`/v1/admin/ai-feedback/${item.id}/request-view`).expect(200);
      const viewed = await audits("feedback.request_viewed");
      expect(viewed).toHaveLength(2);
      expect(viewed[0]).toMatchObject({ actorType: "staff", targetType: "output_feedback", targetId: item.id, after: { workspaceId: a.workspaceId } });
      expect(JSON.stringify(viewed)).not.toContain("Ideas for spring");
    });

    it("mark it reviewed with an internal note, recorded without the note's text; the customer never sees either", async () => {
      const { a, member } = await three();
      const item = (await list(admin, "?reportReason=wrong_facts")).items[0];
      const reviewed = (await editor.post(`/v1/admin/ai-feedback/${item.id}/review`, { staffNote: "  Known issue with prices.  " }).expect(200)).body.data;
      expect(reviewed).toMatchObject({ status: "reviewed", staffNote: "Known issue with prices.", reviewedBy: "Test test-editor-1" });
      expect(reviewed.reviewedAt).toBe(t.clock.now().toISOString());
      // The same again records nothing; a changed note is recorded and keeps the first review.
      await editor.post(`/v1/admin/ai-feedback/${item.id}/review`, { staffNote: "Known issue with prices." }).expect(200);
      t.clock.advance(60_000);
      const again = (await admin.post(`/v1/admin/ai-feedback/${item.id}/review`, { staffNote: "" }).expect(200)).body.data;
      expect(again).toMatchObject({ status: "reviewed", staffNote: null, reviewedBy: "Test test-editor-1", reviewedAt: reviewed.reviewedAt });
      const events = await audits("feedback.reviewed");
      expect(events.map((event) => [event.before, event.after])).toEqual([
        [{ status: "new", noted: false }, { status: "reviewed", noted: true }],
        [{ status: "reviewed", noted: true }, { status: "reviewed", noted: false }],
      ]);
      expect(JSON.stringify(events)).not.toContain("Known issue");
      expect((await list(admin, "?status=reviewed")).total).toBe(1);
      const seen = (await member.browser.get(`${a.chat}/${a.conversationId}`).expect(200)).body.data.messages[1].feedback;
      expect(seen).toEqual({ rating: "not_good", reportReason: "wrong_facts", notes: "The price is invented.\nSecond line." });
      await admin.post(`/v1/admin/ai-feedback/${item.id}/review`, { staffNote: "x".repeat(2001) }).expect(400);
    });

    it("only admins delete an item; it is recorded without the notes", async () => {
      await three();
      const item = (await list(admin, "?reportReason=wrong_facts")).items[0];
      expect((await editor.delete(`/v1/admin/ai-feedback/${item.id}`).expect(403)).body.errorCode).toBe("forbidden");
      await admin.delete(`/v1/admin/ai-feedback/${item.id}`).expect(204);
      await admin.delete(`/v1/admin/ai-feedback/${item.id}`).expect(404);
      await admin.get(`/v1/admin/ai-feedback/${item.id}`).expect(404);
      expect((await list(admin)).total).toBe(2);
      const [deleted] = await audits("feedback.deleted");
      expect(deleted).toMatchObject({ targetId: item.id, before: { rating: "not_good", reportReason: "wrong_facts", model: "simulated-chat", action: "chat" } });
      expect(JSON.stringify(deleted)).not.toContain("invented");
    });

    it("see the numbers per model and action: counts, reports by reason, notes, and credits per good rating", async () => {
      const { a, b } = await three();
      const numbers = (await editor.get("/v1/admin/ai-feedback/numbers").expect(200)).body.data;
      const today = t.clock.now().toISOString().slice(0, 10);
      expect(numbers).toMatchObject({ to: today });
      // Three rated outputs' credits (the first reply twice, the second once) over one good rating.
      const credits = a.reply.credits! * 2 + b.reply.credits!;
      expect(numbers.rows).toEqual([{ model: "simulated-chat", action: "chat", good: 1, notGood: 2, reports: 1, notes: 1, reasons: [{ reason: "wrong_facts", count: 1 }], creditsPerGood: credits }]);
      const tomorrow = new Date(t.clock.now().getTime() + DAY_MS).toISOString().slice(0, 10);
      expect((await admin.get(`/v1/admin/ai-feedback/numbers?from=${tomorrow}&to=${tomorrow}`).expect(200)).body.data.rows).toEqual([]);
    });

    it("customers and signed-out callers are refused", async () => {
      const { a } = await three();
      await a.browser.get("/v1/admin/ai-feedback").expect(401);
      const anonymous = await newBrowser(t);
      await anonymous.get("/v1/admin/ai-feedback/numbers").expect(401);
    });
  });
});

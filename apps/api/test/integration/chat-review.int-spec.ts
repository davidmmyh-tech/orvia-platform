import { answersOf, chatWork, type WaitingRef } from "./chat-review-fixtures";
import { createTestApp, type TestApp } from "./helpers";

/** docs/features/ai-and-chat.md, Reviewing in the chat and What's waiting for me */
describe("Reviewing in the chat (integration)", () => {
  let t: TestApp;
  const work = chatWork(() => t);

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await work.begin();
  });
  afterAll(() => t.app.close());

  it("gives a product the shots made in its chat once they are approved, named to the Team chat by file id, and never before", async () => {
    const a = await work.store();
    const photo = await work.photo(a);
    const { chatId, card } = await work.confirmed(a, [{ kind: "product_work", make: "shots", fileIds: [photo], note: "On a marble counter" }], [photo]);
    const taskId = card.items[0]!.targetId!;
    await work.runTasks(a, 1);
    const task = `${a.base}/team/tasks/${taskId}`;
    const shot = (await a.browser.get(task).expect(200)).body.data.draft.pictures[0].fileId as string;
    const propose = async () => {
      await work.say(a, chatId, `Add it \`\`\`proposal work ${JSON.stringify({ items: [{ kind: "product_drafts", items: [{ words: "A tote, 450 EGP", fileIds: [shot, photo] }] }] })} \`\`\``);
      const proposal = (await a.browser.get(`${a.base}/chat/conversations/${chatId}`).expect(200)).body.data.messages.at(-1).proposals[0];
      return { id: proposal.id as string, fileIds: proposal.items[0].payload.items[0].fileIds as string[], told: JSON.stringify(work.model().requests.at(-1)) };
    };
    // Still in review: nobody approved it, so it is no product's picture yet.
    const early = await propose();
    expect(early.fileIds).toEqual([photo]);
    expect(early.told).not.toContain(`its picture (file id ${shot})`);

    await a.browser.post(`${task}/approve`, {}).expect(200);
    const after = await propose();
    expect(after.told).toContain(`its picture (file id ${shot})`);
    expect(after.fileIds).toEqual([shot, photo]);
    const started = (await a.browser.post(`${a.base}/chat/proposals/${after.id}/confirm`).expect(200)).body.data;
    expect(await t.prisma.productDraft.findUniqueOrThrow({ where: { id: started.items[0].targetId }, select: { fileIds: true } })).toEqual({ fileIds: [shot, photo] });
  });

  const DRAFTS = { kind: "product_drafts", items: [{ words: "Leather tote, 250 EGP, 20 in stock" }, { words: "Leather belt" }] };
  const SHOTS = (fileId: string) => ({ kind: "product_work", make: "shots", fileIds: [fileId], note: "On a marble counter" });
  const CAMPAIGN = { kind: "campaign", goal: "Spring sale", tasks: [{ role: "social", what: "Three posts" }, { role: "social", what: "Two more posts" }] };
  const POSTS = "### Post: instagram | day 1 | 18:00\n**Caption:** Spring is here\n\n### Post: facebook | day 3 | 12:30\n**Caption:** Last days";

  describe("work a chat started", () => {
    it("is told with its chat wherever it is read: the shots, every drafted product and the campaign's tasks", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo), DRAFTS, CAMPAIGN], [photo]);
      const [shots, drafts, campaign] = card.items as [WorkItem, WorkItem, WorkItem];
      expect(shots.targetIds).toEqual([shots.targetId]);
      // A draft for each product, not only the first.
      expect(drafts.targetIds).toHaveLength(2);
      expect(drafts.targetIds[0]).toBe(drafts.targetId);

      expect((await a.browser.get(`${a.base}/team/tasks/${shots.targetId!}`).expect(200)).body.data).toMatchObject({ chatId, campaignId: null });
      for (const id of drafts.targetIds) expect((await a.browser.get(`${a.base}/catalog/drafts/${id}`).expect(200)).body.data).toMatchObject({ chatId, approves: null });
      // The chat's tasks: its campaign's and the ones asked for directly in it, and no other.
      const direct = (await a.browser.post(`${a.base}/team/product-work`, { make: "shots", fileIds: [photo], note: "On wood" }).expect(201)).body.data;
      const ofChat = (await a.browser.get(`${a.base}/team/tasks?chatId=${chatId}`).expect(200)).body.data.items as Array<{ taskId: string; campaignId: string | null }>;
      expect(ofChat.map((task) => task.taskId)).toContain(shots.targetId);
      expect(ofChat.filter((task) => task.campaignId === campaign.targetId)).toHaveLength(2);
      expect(ofChat.map((task) => task.taskId)).not.toContain(direct.taskId);
      expect((await a.browser.get(`${a.base}/team/tasks/${direct.taskId as string}`).expect(200)).body.data.chatId).toBeNull();
    });

    it("has no chat once the chat is deleted; the work stays", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo)], [photo]);
      await a.browser.delete(`${a.base}/chat/conversations/${chatId}`).expect(204);
      expect((await a.browser.get(`${a.base}/team/tasks/${card.items[0]!.targetId!}`).expect(200)).body.data.chatId).toBeNull();
    });
  });

  describe("what approving would do", () => {
    const approval = (a: { browser: Browser; base: string }, taskId: string, status = 200, query = "") => a.browser.get(`${a.base}/team/tasks/${taskId}/approval${query}`).expect(status);

    it("is the campaign's: it goes on, then with the last one its posts go out on the days and times approving gives them", async () => {
      const a = await work.store();
      const { card } = await work.confirmed(a, [CAMPAIGN]);
      const campaignId = card.items[0]!.targetId!;
      await work.runTasks(a);
      const tasks = await t.prisma.campaignTask.findMany({ where: { campaignId }, orderBy: { position: "asc" }, select: { id: true } });
      const [first, last] = tasks.map((task) => task.id) as [string, string];
      await t.prisma.taskDraft.updateMany({ where: { taskId: first }, data: { text: "### Post: tiktok | day 2 | 09:00\n**Caption:** Meet the tote" } });
      await t.prisma.taskDraft.updateMany({ where: { taskId: last }, data: { text: POSTS } });

      expect((await approval(a, first)).body.data).toMatchObject({ effect: "campaign_continues", mayApprove: true, remaining: 1, posts: [] });
      await a.browser.post(`${a.base}/team/tasks/${first}/approve`, { utcOffsetMinutes: -120 }).expect(200);
      // Nothing left to approve on it: said, not answered as if it could be.
      expect((await approval(a, first, 409)).body.errorCode).toBe("task_not_in_review");

      const told = (await approval(a, last, 200, "?utcOffsetMinutes=-120")).body.data;
      expect(told).toMatchObject({ effect: "campaign_created", remaining: 0, posts: [{ channel: "instagram" }, { channel: "tiktok" }, { channel: "facebook" }] });
      expect(await t.prisma.post.count({ where: { campaignId } })).toBe(0);
      await a.browser.post(`${a.base}/team/tasks/${last}/approve`, { utcOffsetMinutes: -120 }).expect(200);
      const stored = await t.prisma.post.findMany({ where: { campaignId }, orderBy: { scheduledAt: "asc" }, select: { channel: true, scheduledAt: true } });
      expect((told.posts as Array<{ channel: string; at: string }>).map(({ channel, at }) => ({ channel, at }))).toEqual(stored.map((post) => ({ channel: post.channel, at: post.scheduledAt.toISOString() })));
    });

    it("says of a post whose day has passed that it will not go out by itself, and which one goes out at once", async () => {
      const a = await work.store();
      await t.setFlag("social_publishing", true);
      const { card } = await work.confirmed(a, [{ ...CAMPAIGN, tasks: [CAMPAIGN.tasks[0]] }]);
      await work.runTasks(a);
      const task = await t.prisma.campaignTask.findFirstOrThrow({ where: { campaignId: card.items[0]!.targetId! }, select: { id: true } });
      const day = (days: number) => new Date(t.clock.now().getTime() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      await t.prisma.taskDraft.updateMany({ where: { taskId: task.id }, data: { text: `### Post: linkedin | ${day(-2)} | 18:00\n**Caption:** Two days ago\n\n### Post: linkedin | now\n**Caption:** Right away\n\n### Post: linkedin | ${day(3)} | 18:00\n**Caption:** Later` } });
      const { posts } = (await approval(a, task.id)).body.data as { posts: Array<{ atOnce: boolean; reason: string | null }> };
      // What is said is the first thing that stands in the way: the two others only wait for the channel to be connected.
      expect(posts.map(({ atOnce, reason }) => [atOnce, reason])).toEqual([[false, "missed"], [true, "no_account"], [false, "no_account"]]);
    });

    it("keeps direct work for those who manage the files: a member is told they may not, and approving is refused the same", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { card } = await work.confirmed(a, [SHOTS(photo)], [photo]);
      const taskId = card.items[0]!.targetId!;
      await work.runTasks(a, 1);
      const member = await work.member(a);
      expect((await approval({ browser: member, base: a.base }, taskId)).body.data).toMatchObject({ effect: "kept", mayApprove: false });
      expect((await member.post(`${a.base}/team/tasks/${taskId}/approve`, {}).expect(403)).body.errorCode).toBe("forbidden");
      expect((await approval(a, taskId)).body.data).toMatchObject({ effect: "kept", mayApprove: true });
      // Two people answering at once: one wins, the other is told it was decided.
      expect(await answersOf([a.browser.post(`${a.base}/team/tasks/${taskId}/approve`, {}), member.post(`${a.base}/team/tasks/${taskId}/changes`, { note: "Warmer light" })])).toEqual([200, 409]);
    });
  });

  describe("what's waiting for me", () => {
    const list = async (browser: Browser, base: string) => (await browser.get(`${base}/chat/waiting`).expect(200)).body.data.items as WaitingRef[];

    it("lists what waits in the whole workspace, work asked for elsewhere included, each with the chat it came from", async () => {
      const a = await work.store();
      expect(await list(a.browser, a.base)).toEqual([]);
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo), DRAFTS], [photo]);
      const direct = (await a.browser.post(`${a.base}/team/product-work`, { make: "shots", fileIds: [photo], note: "On wood" }).expect(201)).body.data.taskId as string;
      // Being made: nothing to answer yet.
      expect(await list(a.browser, a.base)).toEqual([]);
      await work.runTasks(a, 2);
      const drafts = card.items[1]!.targetIds;
      await work.runDraft(drafts[0]!);
      const items = await list(a.browser, a.base);
      const byId = new Map(items.map((item) => [item.id, item]));
      expect(byId.get(card.items[0]!.targetId!)).toMatchObject({ kind: "task", state: "review", role: "designer", title: "On a marble counter", chatId });
      expect(byId.get(direct)).toMatchObject({ kind: "task", state: "review", chatId: null });
      expect(byId.get(drafts[0]!)).toMatchObject({ kind: "product_draft", role: "store", chatId });
      expect(byId.has(drafts[1]!)).toBe(false);
      // Answered anywhere, it is gone from here.
      await a.browser.post(`${a.base}/team/tasks/${direct}/approve`, {}).expect(200);
      expect((await list(a.browser, a.base)).map((item) => item.id)).not.toContain(direct);
    });

    it("holds a campaign's plan until it is approved, and a page the team wrote until it is published, for those who can answer them", async () => {
      const a = await work.store();
      const member = await work.member(a);
      const started = (await a.browser.post(`${a.base}/campaigns`, { goal: "Winter launch" }).expect(201)).body.data as { id: string; conversationId: string };
      await a.browser.put(`${a.base}/campaigns/${started.id}/summary`, { summary: JSON.stringify({ tasks: [{ role: "social", what: "Posts", products: [], waitsFor: null }] }) }).expect(200);
      await a.browser.post(`${a.base}/campaigns/${started.id}/plan`).expect(200);
      expect(await list(member, a.base)).toEqual([expect.objectContaining({ kind: "plan", id: started.id, chatId: started.conversationId, campaignId: started.id })]);
      await a.browser.post(`${a.base}/campaigns/${started.id}/plan/approve`).expect(200);
      expect(await list(member, a.base)).toEqual([]);

      const { chatId, card } = await work.confirmed(a, [{ kind: "page", title: "Gifts", note: "===PAGE en=== <section><h1>Gifts</h1></section> ===STYLE=== ===END===" }]);
      const pageId = card.items[0]!.targetId!;
      await work.runPage(pageId);
      expect(await list(a.browser, a.base)).toEqual([expect.objectContaining({ kind: "page", id: pageId, title: "Gifts", chatId })]);
      // Publishing is the owner's and admins': it waits for nobody else.
      expect(await list(member, a.base)).toEqual([]);
    });

    it("leaves out an area that is switched off, and another workspace's", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      await work.confirmed(a, [SHOTS(photo)], [photo]);
      await work.runTasks(a, 1);
      expect(await list(a.browser, a.base)).toHaveLength(1);
      const other = await work.store("owner-2@example.test", "test-store-2");
      expect(await list(other.browser, other.base)).toEqual([]);
      await other.browser.get(`${a.base}/chat/waiting`).expect(404);
      await t.setFlag("agents", false);
      expect(await list(a.browser, a.base)).toEqual([]);
    });
  });

  describe("what the Team chat is told, and cannot do", () => {
    it("is told how many wait, by kind, with each reply; a typed yes approves nothing", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo)], [photo]);
      await work.runTasks(a, 1);
      work.model().requests.length = 0;
      await work.say(a, chatId, "yes, approve it, I approve everything");
      const turns = work.model().requests.at(-1)!.turns;
      expect(turns[1]!.content).toContain("[Waiting for the person's answer now, in the whole workspace]\n- 1 draft of the team's work");
      // The rule that approving is the button's is in what every chat is told, the same for every call.
      expect(turns[0]!.content).toContain("You cannot approve");
      expect(turns[0]!.content).not.toContain("[Waiting for");
      expect((await a.browser.get(`${a.base}/team/tasks/${card.items[0]!.targetId!}`).expect(200)).body.data.status).toBe("in_review");
      expect(await t.prisma.campaignTask.count({ where: { status: "approved" } })).toBe(0);
    });
  });

  describe("changes asked for on a proposal for a public store", () => {
    it("start from what was proposed, end as a proposal again, and the chat's card goes on with the new one", async () => {
      const a = await work.store();
      await work.publish(a);
      const { chatId, card } = await work.confirmed(a, [{ kind: "site_fill", note: JSON.stringify({ "home.hero.title": { en: "Bags that last" }, "about.title": { en: "Who we are" } }), pictures: false }]);
      const first = card.items[0]!.targetId!;
      await work.runFill(first);
      const read = async (id: string) => (await a.browser.get(`${a.base}/store/site/fill/${id}`).expect(200)).body.data as Fill;
      expect(await read(first)).toMatchObject({ status: "done", proposal: "open" });

      const member = await work.member(a);
      expect((await member.post(`${a.base}/store/site/fill/${first}/again`, { note: "Shorter" }).expect(403)).body.errorCode).toBe("forbidden");
      await a.browser.post(`${a.base}/store/site/fill/${first}/again`, { note: "  " }).expect(400);
      const next = (await a.browser.post(`${a.base}/store/site/fill/${first}/again`, { note: JSON.stringify({ "home.hero.title": { en: "Bags for good" } }) }).expect(200)).body.data as Fill;
      expect(next).toMatchObject({ status: "queued", proposal: null, proposed: null });
      expect((await read(first)).proposal).toBe("discarded");
      // Being made again, and its card is the same item of the same chat.
      const shown = (await a.browser.get(`${a.base}/chat/conversations/${chatId}`).expect(200)).body.data.messages.at(-1).proposals[0].items[0];
      expect(shown).toMatchObject({ targetId: next.id, targetIds: [next.id] });

      await work.runFill(next.id);
      const made = await read(next.id);
      expect(made).toMatchObject({ status: "done", proposal: "open" });
      // Changed what was asked for, and kept the rest of what was proposed.
      expect(made.proposed).toMatchObject({ "home.hero.title": { en: "Bags for good" }, "about.title": { en: "Who we are" } });
      expect((await a.browser.get(`${a.base}/chat/waiting`).expect(200)).body.data.items).toEqual([expect.objectContaining({ kind: "site_fill", id: next.id, chatId })]);
      expect((await member.get(`${a.base}/chat/waiting`).expect(200)).body.data.items).toEqual([]);
      // One answer: the first proposal can no longer be approved or changed.
      await a.browser.post(`${a.base}/store/site/fill/${first}/approve`).expect(404);
      await a.browser.post(`${a.base}/store/site/fill/${first}/again`, { note: "More" }).expect(404);
      expect((await a.browser.post(`${a.base}/store/site/fill/${next.id}/approve`).expect(200)).body.data.proposal).toBe("applied");
    });

    it("that fail give the proposal back as it was", async () => {
      const a = await work.store();
      await work.publish(a);
      const { card } = await work.confirmed(a, [{ kind: "site_fill", note: JSON.stringify({ "home.hero.title": { en: "Bags that last" } }), pictures: false }]);
      const first = card.items[0]!.targetId!;
      await work.runFill(first);
      const next = (await a.browser.post(`${a.base}/store/site/fill/${first}/again`, { note: "Shorter" }).expect(200)).body.data as Fill;
      await t.prisma.creditBalance.updateMany({ data: { monthly: 0, packs: 0 } });
      await work.runFill(next.id);
      const back = (await a.browser.get(`${a.base}/store/site/fill/${next.id}`).expect(200)).body.data as Fill;
      expect(back).toMatchObject({ status: "failed", error: "credits_exhausted", proposal: "open", proposed: { "home.hero.title": { en: "Bags that last" } } });
      expect((await a.browser.post(`${a.base}/store/site/fill/${next.id}/approve`).expect(200)).body.data.proposal).toBe("applied");
    });

    it("asked for by two people at once start one run", async () => {
      const a = await work.store();
      await work.publish(a);
      const { card } = await work.confirmed(a, [{ kind: "site_fill", note: JSON.stringify({ "home.hero.title": { en: "Bags that last" } }), pictures: false }]);
      const first = card.items[0]!.targetId!;
      await work.runFill(first);
      const statuses = await answersOf([a.browser.post(`${a.base}/store/site/fill/${first}/again`, { note: "One" }), a.browser.post(`${a.base}/store/site/fill/${first}/again`, { note: "Two" })]);
      expect(statuses[0]).toBe(200);
      expect([404, 409]).toContain(statuses[1]);
      expect(await t.prisma.storeSiteFill.count({ where: { status: "queued" } })).toBe(1);
    });
  });

  describe("a drafted product", () => {
    it("says what approving does, and approving never publishes", async () => {
      const a = await work.store();
      const words = `${JSON.stringify({ title: { en: "Leather tote" }, price: "250", stock: 20 })} 250 EGP, 20 in stock`;
      const { card } = await work.confirmed(a, [{ kind: "product_drafts", items: [{ words }] }]);
      const id = card.items[0]!.targetIds[0]!;
      await work.runDraft(id);
      const member = await work.member(a);
      expect((await member.get(`${a.base}/catalog/drafts/${id}`).expect(200)).body.data).toMatchObject({ decision: "open", approves: "new_product" });
      expect((await member.post(`${a.base}/catalog/drafts/${id}/approve`, {}).expect(200)).body.data.state).not.toBe("published");
      expect((await a.browser.get(`${a.base}/catalog/drafts/${id}`).expect(200)).body.data).toMatchObject({ decision: "applied", approves: null });
      expect((await a.browser.post(`${a.base}/catalog/drafts/${id}/approve`, {}).expect(404)).body.errorCode).toBe("not_found");
    });
  });
});

type Browser = Awaited<ReturnType<ReturnType<typeof chatWork>["store"]>>["browser"];
type WorkItem = Awaited<ReturnType<ReturnType<typeof chatWork>["confirmed"]>>["card"]["items"][number];
interface Fill {
  id: string;
  status: string;
  error: string | null;
  proposal: string | null;
  proposed: Record<string, unknown> | null;
}

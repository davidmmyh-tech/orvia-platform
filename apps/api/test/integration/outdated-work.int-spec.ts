import { startCampaign } from "./chat-fixtures";
import { chatWork, type WorkCard, type Workspace } from "./chat-review-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const SHOTS = (fileId: string, more: object = {}) => ({ kind: "product_work", make: "shots", fileIds: [fileId], note: "On a marble counter", ...more });
const POSTS = { role: "social", what: "Three posts" };
const PICTURES = { role: "designer", what: "A picture for each post", waitsFor: 1 };
const CAMPAIGN = (tasks: object[], more: object = {}) => ({ kind: "campaign", goal: "Spring sale", tasks, ...more });
/** What a role is told of the draft its work takes the place of. */
const REPLACED = "[The draft this takes the place of]";

/** docs/features/ai-and-chat.md, When a card is outdated: work of a chat asked for again in another way before it was approved */
describe("Outdated work of a chat (integration)", () => {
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

  const task = async (a: Workspace, taskId: string) => (await a.browser.get(`${a.base}/team/tasks/${taskId}`).expect(200)).body.data as { status: string; replacedById: string | null; chatId: string | null; campaignId: string | null; draft: { text: string } | null };
  const tasksOf = async (a: Workspace, chatId: string) => (await a.browser.get(`${a.base}/team/tasks?chatId=${chatId}`).expect(200)).body.data.items as Array<{ taskId: string; campaignId: string | null; chatId: string | null }>;
  const plan = async (a: Workspace, campaignId: string) => (await a.browser.get(`${a.base}/campaigns/${campaignId}/plan`).expect(200)).body.data as { tasks: Array<{ id: string; role: string; what: string; status: string }> };
  const approve = (a: Workspace, taskId: string, status = 200) => a.browser.post(`${a.base}/team/tasks/${taskId}/approve`, {}).expect(status);
  /** Everything the last call to the model was told. */
  const told = () => JSON.stringify(work.model().requests.at(-1));
  const chat = async (a: Workspace) => (await a.browser.post(`${a.base}/chat/conversations`, { content: "Hello" }).expect(201)).body.data.conversation.id as string;
  const refusals = (card: WorkCard) => card.items.map((item) => item.errorCode);

  describe("pictures and videos asked for directly", () => {
    it("names what a change would replace while it waits, ends it when the change is confirmed, and starts the new one from its draft", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo)], [photo]);
      const first = card.items[0]!.targetId!;
      await work.runTasks(a, 1);
      const draft = (await task(a, first)).draft!.text;

      const change = await work.proposed(a, chatId, [SHOTS(photo, { note: "On dark wood", changes: first })]);
      expect(change).toMatchObject({ standing: "current", items: [{ state: "waiting", replaces: [first] }] });
      // The Team chat was told the work by its id, which is how it names it.
      expect(told()).toContain(first);
      // Until it is confirmed nothing happened to the first: put aside, it is approved as it was.
      expect(await task(a, first)).toMatchObject({ status: "in_review", replacedById: null });

      const done = await work.confirm(a, change.id);
      const second = done.items[0]!.targetId!;
      expect(done.items[0]).toMatchObject({ state: "started", replaces: [] });
      expect(await task(a, first)).toMatchObject({ status: "cancelled", replacedById: second, chatId });
      expect((await approve(a, first, 409)).body.errorCode).toBe("task_not_in_review");
      expect((await tasksOf(a, chatId)).map((each) => each.taskId)).toEqual([second]);

      await work.runTasks(a, 1);
      expect(told()).toContain(REPLACED);
      expect(told()).toContain(JSON.stringify(draft).slice(1, -1));
      expect(await task(a, second)).toMatchObject({ status: "in_review", replacedById: null });
      await approve(a, second);
    });

    it("starts from the last draft there was when a change is changed again before anything was made", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo)], [photo]);
      await work.runTasks(a, 1);
      const second = (await work.confirm(a, (await work.proposed(a, chatId, [SHOTS(photo, { note: "On dark wood", changes: card.items[0]!.targetId })])).id)).items[0]!.targetId!;
      await work.confirm(a, (await work.proposed(a, chatId, [SHOTS(photo, { note: "On pale wood", changes: second })])).id);
      await work.runTasks(a, 1);
      expect(told()).toContain("On pale wood");
      expect(told()).toContain(REPLACED);
    });

    it("replaces nothing that was approved, put aside or asked for in another chat: what is asked for is more work", async () => {
      const a = await work.store();
      const photo = await work.photo(a);
      const { chatId, card } = await work.confirmed(a, [SHOTS(photo), SHOTS(photo, { note: "On a shelf" })], [photo]);
      const elsewhere = await work.confirmed(a, [SHOTS(photo)], [photo]);
      await work.runTasks(a, 3);
      const [approved, aside] = card.items.map((item) => item.targetId!) as [string, string];
      const other = elsewhere.card.items[0]!.targetId!;
      await approve(a, approved);
      await a.browser.post(`${a.base}/team/tasks/${aside}/discard`).expect(200);

      for (const id of [approved, aside, other]) {
        const change = await work.proposed(a, chatId, [SHOTS(photo, { changes: id })]);
        expect(change.items[0]!.replaces).toEqual([]);
        expect((await work.confirm(a, change.id)).status).toBe("confirmed");
      }
      expect(await task(a, approved)).toMatchObject({ status: "approved", replacedById: null });
      expect(await task(a, aside)).toMatchObject({ status: "cancelled", replacedById: null });
      expect(await task(a, other)).toMatchObject({ status: "in_review", replacedById: null });
    });
  });

  describe("a campaign that is approved", () => {
    it("says which of its drafts a change replaces, and the plan goes on with the new task in their place", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [CAMPAIGN([POSTS, { role: "social", what: "Two stories" }])]);
      const campaignId = card.items[0]!.targetId!;
      await work.runTasks(a);
      const [posts, stories] = (await plan(a, campaignId)).tasks.map((each) => each.id) as [string, string];
      const draft = (await task(a, posts)).draft!.text;

      const change = await work.proposed(a, chatId, [CAMPAIGN([{ ...POSTS, what: "Three warmer posts", changes: posts }])]);
      expect(change.items[0]!.replaces).toEqual([posts]);
      expect(change.notes).toContain("changes_approved");
      expect(change.notes).not.toContain("joins_campaign");
      expect((await work.confirm(a, change.id)).items[0]).toMatchObject({ targetId: campaignId, replaces: [] });

      const after = await plan(a, campaignId);
      const next = after.tasks.find((each) => each.what === "Three warmer posts")!;
      expect(after.tasks.map((each) => each.id)).toEqual([stories, next.id]);
      expect(await task(a, posts)).toMatchObject({ status: "cancelled", replacedById: next.id, chatId });
      expect((await approve(a, posts, 409)).body.errorCode).toBe("task_not_in_review");

      await work.runTasks(a);
      expect(told()).toContain(REPLACED);
      expect(told()).toContain(JSON.stringify(draft.slice(0, 40)).slice(1, -1));
    });

    it("replaces a picture that was made from the posts that change, and leaves one that was not", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [CAMPAIGN([POSTS, PICTURES])]);
      const campaignId = card.items[0]!.targetId!;
      await work.runTasks(a);
      const [posts, pictures] = (await plan(a, campaignId)).tasks.map((each) => each.id) as [string, string];
      // Only the pictures: the posts stay as they are.
      expect((await work.proposed(a, chatId, [CAMPAIGN([{ role: "designer", what: "Warmer pictures", changes: pictures }])])).items[0]!.replaces).toEqual([pictures]);
      expect((await work.proposed(a, chatId, [CAMPAIGN([{ ...POSTS, changes: posts }])])).items[0]!.replaces).toContain(posts);
    });

    it("writes its landing page again as the same page, from what the page is now", async () => {
      const a = await work.store();
      const LANDING = (words: string, more: object = {}) => ({ role: "web", what: `===PAGE en=== <section><h1>${words}</h1></section> ===STYLE=== ===END===`, ...more });
      const { chatId, card } = await work.confirmed(a, [CAMPAIGN([LANDING("Warm")])]);
      await work.runTasks(a);
      const [first] = (await plan(a, card.items[0]!.targetId!)).tasks.map((each) => each.id) as [string];
      const before = await t.prisma.storePage.findMany({ select: { id: true, revision: true } });

      const change = await work.proposed(a, chatId, [CAMPAIGN([LANDING("Warmer", { changes: first })])]);
      expect(change.items[0]!.replaces).toEqual([first]);
      await work.confirm(a, change.id);
      await work.runTasks(a);
      expect(told()).toContain("[The page as it is now: keep what the person did not ask to change]\\n<section><h1>Warm</h1></section>");
      const after = await t.prisma.storePage.findMany({ select: { id: true, revision: true } });
      expect(after).toEqual([{ id: before[0]!.id, revision: before[0]!.revision + 1 }]);
      const next = (await task(a, first)).replacedById!;
      expect(await t.prisma.taskDraft.findFirstOrThrow({ where: { taskId: next }, select: { pageId: true, text: true } })).toEqual({ pageId: before[0]!.id, text: "Warmer" });
    });

    it("joins the campaign its chat has, says so, and ends nothing", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [CAMPAIGN([POSTS])]);
      const more = await work.proposed(a, chatId, [CAMPAIGN([{ role: "social", what: "One more post" }])]);
      expect(more).toMatchObject({ items: [{ replaces: [] }] });
      expect(more.notes).toContain("joins_campaign");
      expect(more.notes).not.toContain("changes_approved");
      expect((await work.confirm(a, more.id)).items[0]!.targetId).toBe(card.items[0]!.targetId);
      expect((await plan(a, card.items[0]!.targetId!)).tasks.map((each) => each.what)).toEqual(["Three posts", "One more post"]);
    });
  });

  describe("a campaign whose plan waits for the person", () => {
    it("is named itself, as its plan is written over whole; confirmed, that plan is approved and nothing waits", async () => {
      const a = await work.store();
      const { id: chatId, campaignId } = await startCampaign(a.browser, a.workspaceId, "Winter launch");
      await a.browser.put(`${a.base}/campaigns/${campaignId}/summary`, { summary: JSON.stringify({ tasks: [POSTS] }) }).expect(200);
      expect((await a.browser.post(`${a.base}/campaigns/${campaignId}/plan`).expect(200)).body.data.status).toBe("draft");

      const card = await work.proposed(a, chatId, [CAMPAIGN([{ role: "social", what: "Two warmer posts" }])]);
      expect(card).toMatchObject({ standing: "current", items: [{ replaces: [campaignId] }] });
      expect(card.notes).not.toContain("joins_campaign");
      // Until it is confirmed, the plan is as it was.
      expect(await plan(a, campaignId)).toMatchObject({ status: "draft", tasks: [{ what: "Three posts" }] });

      expect((await work.confirm(a, card.id)).items[0]).toMatchObject({ targetId: campaignId, replaces: [] });
      expect(await plan(a, campaignId)).toMatchObject({ status: "approved", tasks: [{ what: "Two warmer posts" }] });
    });
  });

  describe("another campaign in the same chat", () => {
    it("starts beside the first one, is found in the chat, and is changed there without touching the first", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [CAMPAIGN([POSTS])]);
      const first = card.items[0]!.targetId!;
      const other = await work.proposed(a, chatId, [CAMPAIGN([{ role: "social", what: "Two posts for Eid" }], { goal: "Eid offers", separate: true })]);
      expect(other.notes).not.toContain("joins_campaign");
      const second = (await work.confirm(a, other.id)).items[0]!.targetId!;
      expect(second).not.toBe(first);
      expect((await plan(a, first)).tasks.map((each) => each.what)).toEqual(["Three posts"]);
      const [eid] = (await plan(a, second)).tasks;
      // Both are the chat's: listed with it, and each task leads back to the chat that holds its card.
      expect((await tasksOf(a, chatId)).map((each) => each.campaignId).sort()).toEqual([first, second].sort());
      expect(await task(a, eid!.id)).toMatchObject({ chatId, campaignId: second });

      // Told of both, the Team chat changes the second by its task's id; "separate" is not needed for that.
      const change = await work.proposed(a, chatId, [CAMPAIGN([{ role: "social", what: "Three posts for Eid", changes: eid!.id }], { goal: "Eid offers" })]);
      expect(told()).toContain(eid!.id);
      expect(change).toMatchObject({ items: [{ replaces: [eid!.id] }] });
      expect((await work.confirm(a, change.id)).items[0]!.targetId).toBe(second);
      expect((await plan(a, second)).tasks.map((each) => each.what)).toEqual(["Three posts for Eid"]);
      expect((await plan(a, first)).tasks.map((each) => each.status)).toEqual(["queued"]);
    });

    it("is simply the chat's own when the chat has none yet", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [CAMPAIGN([POSTS], { separate: true })]);
      expect(await t.prisma.campaign.count({ where: { workspaceId: a.workspaceId } })).toBe(1);
      expect((await a.browser.get(`${a.base}/chat/conversations/${chatId}`).expect(200)).body.data.conversation.campaignId).toBe(card.items[0]!.targetId);
    });
  });

  describe("a drafted product", () => {
    it("is drafted again in its place while nobody approved it, and changes the product once it is approved", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [{ kind: "product_drafts", items: [{ words: "Leather tote, 250 EGP" }] }]);
      const draftId = card.items[0]!.targetId!;
      const change = await work.proposed(a, chatId, [{ kind: "product_drafts", items: [{ words: "Call it the city tote", changes: draftId }] }]);
      expect(change.items[0]!.replaces).toEqual([draftId]);
      expect((await work.confirm(a, change.id)).items[0]).toMatchObject({ targetId: draftId, replaces: [] });
      expect(await t.prisma.productDraft.count({ where: { storeId: a.storeId } })).toBe(1);
    });

    it("of a product in the store is the one meant when only the product is named, and what it already said goes with the change", async () => {
      const a = await work.store();
      const product = (await a.browser.post(`${a.base}/catalog/products`, { title: { en: "Card holder", ar: "" } }).expect(201)).body.data as { id: string };
      const item = (words: string) => ({ kind: "product_drafts", items: [{ words, productId: product.id }] });
      const { chatId, card } = await work.confirmed(a, [item("The price is 350 EGP")]);
      const draftId = card.items[0]!.targetId!;
      await work.runDraft(draftId, { price: 350 });
      expect(await t.prisma.productDraft.findUniqueOrThrow({ where: { id: draftId } })).toMatchObject({ status: "done", decision: "open" });

      const change = await work.proposed(a, chatId, [item("The stock is 20")]);
      expect(change.items[0]!.replaces).toEqual([draftId]);
      expect((await work.confirm(a, change.id)).items[0]).toMatchObject({ state: "started", targetId: draftId });
      const { words } = await t.prisma.productDraft.findUniqueOrThrow({ where: { id: draftId } });
      expect(words).toMatch(/^The stock is 20\n[\s\S]*The price is 350 EGP$/);

      // One asked for in another chat is not this chat's to change: nothing is replaced, and it is refused.
      const other = await chat(a);
      const elsewhere = await work.proposed(a, other, [item("The price is 10 EGP")]);
      expect(elsewhere.items[0]!.replaces).toEqual([]);
      expect(refusals(await work.confirm(a, elsewhere.id))).toEqual(["product_draft_open"]);
      expect((await t.prisma.productDraft.findUniqueOrThrow({ where: { id: draftId } })).words).toBe(words);
    });
  });

  describe("a card the person changed by hand", () => {
    it("is told to the Team chat as it is now, so a change asked for in words starts from it", async () => {
      const a = await work.store();
      const chatId = await chat(a);
      const card = await work.proposed(a, chatId, [CAMPAIGN([POSTS])]);
      await a.browser.put(`${a.base}/chat/proposals/${card.id}/items/0`, { payload: { goal: "Spring sale", direction: "Always mention free gift wrapping", tasks: [POSTS] } }).expect(200);
      await work.proposed(a, chatId, [CAMPAIGN([POSTS, POSTS])]);
      expect(told()).toContain("Always mention free gift wrapping");
      expect(told()).toContain("keep every word of it that the person did not ask to change");
    });
  });

  describe("the store's site", () => {
    const SITE = (title: string) => ({ kind: "site_fill", note: JSON.stringify({ "home.hero.title": { en: title } }), pictures: false });

    it("takes the place of the draft that waits, whose card goes on with the new one", async () => {
      const a = await work.store();
      await work.publish(a);
      const { chatId, card } = await work.confirmed(a, [SITE("Bags that last")]);
      const first = card.items[0]!.targetId!;
      // Nothing to replace while it is being drafted, and another cannot start.
      const early = await work.proposed(a, chatId, [SITE("Too early")]);
      expect(early.items[0]!.replaces).toEqual([]);
      expect(refusals(await work.confirm(a, early.id))).toEqual(["site_fill_running"]);

      await work.runFill(first);
      const change = await work.proposed(a, chatId, [SITE("Bags for every day")]);
      expect(change.items[0]!.replaces).toEqual([first]);
      const second = (await work.confirm(a, change.id)).items[0]!.targetId!;
      expect(second).not.toBe(first);
      // One draft, under both cards: the page shows it live under the newest.
      expect((await a.browser.get(`${a.base}/chat/conversations/${chatId}`).expect(200)).body.data.messages.flatMap((message: { proposals: WorkCard[] }) => message.proposals.flatMap((each) => each.items.map((item) => item.targetId)))).toEqual([second, null, second]);
      expect((await a.browser.post(`${a.base}/store/site/fill/${first}/approve`)).status).toBe(404);
      await work.runFill(second);
      await a.browser.post(`${a.base}/store/site/fill/${second}/approve`).expect(200);
      expect((await a.browser.get(`${a.base}/store/site`).expect(200)).body.data.settings.home.hero.title.en).toBe("Bags for every day");
    });

    it("is the owner's and admins' to change: a member sees the card and cannot confirm it", async () => {
      const a = await work.store();
      const { chatId } = await work.confirmed(a, [SITE("Bags that last")]);
      const card = await work.proposed(a, chatId, [SITE("Another")]);
      const member = { browser: await work.member(a), base: a.base };
      expect((await work.card(member, chatId)).canConfirm).toBe(false);
      expect((await member.browser.post(`${a.base}/chat/proposals/${card.id}/confirm`).expect(403)).body.errorCode).toBe("forbidden");
    });
  });

  describe("a page of the store", () => {
    const PAGE = (title: string, words: string, more: object = {}) => ({ kind: "page", title, note: `===PAGE en=== <section><h1>${words}</h1></section> ===STYLE=== ===END===`, pictures: false, ...more });
    const page = async (a: Workspace, pageId: string) => (await a.browser.get(`${a.base}/store/pages/${pageId}`).expect(200)).body.data as { title: { en: string }; draft: { en: { html: string } | null } };

    it("is written again as its own draft, keeping its title, and no second page is made", async () => {
      const a = await work.store();
      const { chatId, card } = await work.confirmed(a, [PAGE("Winter sale", "Warm")]);
      const pageId = card.items[0]!.targetId!;
      await work.runPage(pageId);
      expect((await page(a, pageId)).draft.en!.html).toContain("Warm");

      const change = await work.proposed(a, chatId, [PAGE("Another title", "Warmer", { changes: pageId })]);
      expect(told()).toContain(pageId);
      expect(change.items[0]!.replaces).toEqual([pageId]);
      expect((await work.confirm(a, change.id)).items[0]).toMatchObject({ state: "started", targetId: pageId, replaces: [] });
      await work.runPage(pageId);
      expect(await page(a, pageId)).toMatchObject({ title: { en: "Winter sale" }, draft: { en: { html: "<section><h1>Warmer</h1></section>" } } });
      expect(await t.prisma.storePage.count({ where: { storeId: a.storeId } })).toBe(1);
    });

    it("is refused when it names a page this chat did not ask for: its note says only what to change", async () => {
      const a = await work.store();
      const elsewhere = await work.confirmed(a, [PAGE("Winter sale", "Warm")]);
      const { chatId } = await work.confirmed(a, [CAMPAIGN([POSTS])]);
      const card = await work.proposed(a, chatId, [PAGE("Winter sale", "Warmer", { changes: elsewhere.card.items[0]!.targetId })]);
      expect(card.items[0]!.replaces).toEqual([]);
      expect(refusals(await work.confirm(a, card.id))).toEqual(["not_found"]);
      expect(await t.prisma.storePage.count({ where: { storeId: a.storeId } })).toBe(1);
    });
  });
});

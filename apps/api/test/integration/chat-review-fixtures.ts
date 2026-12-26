import sharp from "sharp";
import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { ProductDrafts } from "@/modules/core/commerce/commerce.module";
import { PageRuns } from "@/modules/core/pages/pages.module";
import { SiteFills } from "@/modules/core/sites/sites.module";
import { TaskRunner } from "@/modules/core/team/team.module";
import { accountsFixtures } from "./accounts-fixtures";
import { prepareWorkspace } from "./chat-fixtures";
import { newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
/** The simulated text model costs a micro-dollar a token. One credit covers $0.0001. */
const SETTINGS = { textModel: null, creditMicroUsd: 100, dailyCapMicroUsd: 50_000_000, balanceAlertMicroUsd: null };
const FLAGS = ["ai_chat", "agents", "ai_media", "sites", "site_pages", "brand_assets", "workspace_brief"];

/** A picture as the Designer writes it. */
const SHOT = "### Picture: | square\nThe product from the photo, unchanged, on a marble counter in morning light.";

export interface WaitingRef {
  kind: string;
  id: string;
  state: string;
  role: string;
  title: string;
  campaignId: string | null;
  chatId: string | null;
}
interface WorkCard {
  id: string;
  status: string;
  items: Array<{ kind: string; state: string; target: string | null; targetId: string | null; targetIds: string[]; errorCode: string | null }>;
}
interface Workspace {
  browser: Browser;
  accountId: string;
  workspaceId: string;
  storeId: string;
  base: string;
}

/** The status each of these requests answered, the accepted one first: for two people at once. */
export const answersOf = async (requests: Array<PromiseLike<{ status: number }>>): Promise<number[]> => (await Promise.all(requests)).map((response) => response.status).sort((a, b) => a - b);

/** Work asked for in a chat, up to where a person reviews it: what the specs of the chat's cards start from. */
export function chatWork(app: () => TestApp) {
  const fx = accountsFixtures(app, { plan: true });
  const later = () => app().clock.advance(1_000);
  const model = () => app().app.get<SimulatedTextModel>(TEXT_MODEL);

  /** Sends a message and reads the reply to its end. */
  async function say(a: Workspace, chatId: string, content: string, fileIds: string[] = []) {
    later();
    await a.browser.post(`${a.base}/chat/conversations/${chatId}/messages`, { content, fileIds }).expect(201);
    await a.browser.post(`${a.base}/chat/conversations/${chatId}/reply`).buffer(true).expect(200);
  }

  return {
    model,
    say,
    async begin(): Promise<void> {
      const t = app();
      await t.setBaseStorage(0);
      for (const flag of FLAGS) await t.setFlag(flag, true);
      model().requests.length = 0;
      await t.createStaff({ username: "test-admin-1", role: "admin" });
      const admin = await newBrowser(t);
      await admin.signIn("test-admin-1");
      await admin.put("/v1/admin/ai-settings", { revision: 0, ...SETTINGS }).expect(200);
    },
    /** A prepared workspace with credits and a store that has its address. */
    async store(email = "owner-1@example.test", slug = "test-store-1", credits = 50_000): Promise<Workspace> {
      const t = app();
      const a = await fx.account(email, ["Test Business 1"]);
      await fx.setPlanLimits(a.accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: false, max: credits }, storageMb: { unlimited: true } });
      const now = t.clock.now();
      await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: credits, packs: 0, allowance: credits, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } });
      const workspaceId = a.workspaces[0]!.id;
      await prepareWorkspace(t, a.browser, workspaceId);
      const base = `/v1/workspaces/${workspaceId}`;
      const storeId = (await a.browser.put(`${base}/store`, { slug, languages: ["en", "ar"], defaultLanguage: "en" }).expect(200)).body.data.id as string;
      return { browser: a.browser, accountId: a.accountId, workspaceId, storeId, base };
    },
    member: async (a: Workspace): Promise<Browser> => (await fx.member(a.accountId, [a.workspaceId])).browser,
    async photo(a: Workspace): Promise<string> {
      const bytes = await sharp({ create: { width: 640, height: 640, channels: 3, background: { r: 10, g: 120, b: 200 } } }).png().toBuffer();
      return (await a.browser.upload(`${a.base}/files`, { kind: "photo" }, { bytes, name: "tote.png", type: "image/png" }).expect(201)).body.data.id as string;
    },
    async publish(a: Workspace): Promise<void> {
      await writePolicies(app().prisma, a.storeId);
      await app().prisma.store.update({ where: { id: a.storeId }, data: { publishedAt: app().clock.now() } });
    },
    /** A chat in which the Team chat proposed this work and the person confirmed it, every item started. The simulated model repeats the message, so the block in it comes back as the proposal. */
    async confirmed(a: Workspace, items: object[], fileIds: string[] = []): Promise<{ chatId: string; card: WorkCard }> {
      const content = `Do it \`\`\`proposal work ${JSON.stringify({ items })} \`\`\``;
      const chatId = (await a.browser.post(`${a.base}/chat/conversations`, { content, fileIds }).expect(201)).body.data.conversation.id as string;
      later();
      await a.browser.post(`${a.base}/chat/conversations/${chatId}/reply`).buffer(true).expect(200);
      const proposal = (await a.browser.get(`${a.base}/chat/conversations/${chatId}`).expect(200)).body.data.messages.at(-1).proposals[0] as WorkCard;
      const card = (await a.browser.post(`${a.base}/chat/proposals/${proposal.id}/confirm`).expect(200)).body.data as WorkCard;
      expect(card.items.map((item) => item.errorCode ?? item.state)).toEqual(items.map(() => "started"));
      return { chatId, card };
    },
    // The worker's part of each kind.
    /** `shots`: how many of the tasks are product shots. The simulated model otherwise repeats what it was asked, which holds no shot. */
    async runTasks(a: Workspace, shots = 0): Promise<void> {
      later();
      const spy = jest.spyOn(model(), "stream");
      for (let i = 0; i < shots; i++)
        spy.mockImplementationOnce(async function* () {
          yield { type: "start", taskId: "task-1" };
          yield { type: "text", text: SHOT };
          yield { type: "done", finish: "stop", usage: { inputTokens: 10, outputTokens: 10, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
        });
      try {
        await app().app.get(TaskRunner, { strict: false }).runWorkspace(a.workspaceId);
      } finally {
        spy.mockRestore();
      }
    },
    async runDraft(draftId: string): Promise<void> {
      later();
      await app().app.get(ProductDrafts, { strict: false }).run(draftId);
    },
    async runFill(fillId: string): Promise<void> {
      later();
      await app().app.get(SiteFills, { strict: false }).run(fillId);
    },
    async runPage(pageId: string): Promise<void> {
      later();
      const run = await app().prisma.storePageRun.findFirstOrThrow({ where: { pageId }, select: { id: true } });
      await app().app.get(PageRuns, { strict: false }).run(run.id);
    },
  };
}

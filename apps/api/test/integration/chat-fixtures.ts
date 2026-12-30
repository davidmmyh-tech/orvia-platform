import type { SimulatedTextModel } from "@/infra/providers/ai/adapters/simulated-text-model.adapter";
import { TEXT_MODEL } from "@/infra/providers/ai/text-model.port";
import { AiMediaModels } from "@/modules/core/ai/domain/ai-media-models";
import type { newBrowser, TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** The required sections of a brief: with them a workspace is prepared, and its team can work. */
const BUSINESS = { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
const AUDIENCE = { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" };
const VOICE = { tones: ["warm", "premium"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: null };
const PRODUCT = { name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", isKey: true };

/** Waits for a condition, never for a time (testing skill, rule 4). Fails after ten seconds. */
export async function until(met: () => Promise<boolean> | boolean): Promise<void> {
  for (const end = Date.now() + 10_000; !(await met()); await new Promise((resolve) => setTimeout(resolve, 20))) if (Date.now() > end) throw new Error("The condition was not met in time");
}

/** No model for a video's sound can be used now, as when its prices cannot be read. The other kinds stay as they are. Until the mock is restored. */
export function noSoundModels(t: TestApp) {
  const models = t.app.get(AiMediaModels, { strict: false });
  const factsFor = models.factsFor.bind(models);
  return jest.spyOn(models, "factsFor").mockImplementation((kind) => (kind === "music" || kind === "speech" ? Promise.resolve(null) : factsFor(kind)));
}

/** The next answer of the model writes `first`, then waits until the test calls `go` or the answer is stopped, and only then writes `rest`: what a chat is like while it is being answered. */
export function heldAnswer(t: TestApp, first = "First", rest = " and the rest."): { go: () => void; asked: () => boolean } {
  let go!: () => void;
  const gate = new Promise<void>((resolve) => (go = resolve));
  let asked = false;
  jest.spyOn(t.app.get<SimulatedTextModel>(TEXT_MODEL), "stream").mockImplementationOnce(async function* ({ signal }) {
    yield { type: "start", taskId: "task-held" };
    if (first) yield { type: "text", text: first };
    asked = true;
    await Promise.race([gate, new Promise((resolve) => (signal?.aborted ? resolve(null) : signal?.addEventListener("abort", resolve, { once: true })))]);
    signal?.throwIfAborted();
    yield { type: "text", text: rest };
    yield { type: "done", finish: "stop", usage: { inputTokens: 100, outputTokens: 100, cachedTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, costMicroUsd: null } };
  });
  return { go, asked: () => asked };
}

/** Prepares a workspace as its owner would (docs/features/workspace-brief.md), so campaigns can start in it. */
export async function prepareWorkspace(t: TestApp, owner: Browser, workspaceId: string): Promise<void> {
  await t.setFlag("workspace_brief", true);
  const brief = `/v1/workspaces/${workspaceId}/brief`;
  await owner.put(`${brief}/business`, BUSINESS).expect(200);
  await owner.put(`${brief}/audience`, AUDIENCE).expect(200);
  await owner.put(`${brief}/voice`, VOICE).expect(200);
  await owner.post(`${brief}/products`, PRODUCT).expect(201);
}

export interface StartedChat {
  /** The chat's id (the conversation), as the chat routes take it. */
  id: string;
  campaignId: string;
  title: string;
}

/** Starts a campaign with `goal`. Its chat is empty. */
export async function startCampaign(browser: Browser, workspaceId: string, goal: string): Promise<StartedChat> {
  const campaign = (await browser.post(`/v1/workspaces/${workspaceId}/campaigns`, { goal }).expect(201)).body.data as { id: string; conversationId: string; title: string };
  return { id: campaign.conversationId, campaignId: campaign.id, title: campaign.title };
}

/** Starts a campaign and sends its first message, the same text as the goal. The reply is asked for next. */
export async function startChat(browser: Browser, workspaceId: string, body: { content: string; fileIds?: string[] }): Promise<StartedChat> {
  const started = await startCampaign(browser, workspaceId, body.content.trim());
  await browser.post(`/v1/workspaces/${workspaceId}/chat/conversations/${started.id}/messages`, body).expect(201);
  return started;
}

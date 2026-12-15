import type { newBrowser, TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

/** The required sections of a brief: with them a workspace is prepared, and its team can work. */
const BUSINESS = { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
const AUDIENCE = { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" };
const VOICE = { tones: ["warm", "premium"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: null };
const PRODUCT = { name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", isKey: true };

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

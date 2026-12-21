import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the channels module (social-publishing.md). Hooks and queries call these, never `api` directly. */

export type SocialAccount = components["schemas"]["SocialAccountDto"];
export type SocialAccounts = components["schemas"]["SocialAccountsDto"];
export type SocialConnection = components["schemas"]["SocialConnectionDto"];
export type SocialOption = components["schemas"]["SocialOptionDto"];
export type Channel = components["schemas"]["PostChannel"];
export type TiktokChoices = components["schemas"]["SetTiktokChoicesDto"];
/** Every channel that can be connected, in the order they are shown. Fails to compile when the API's list changes. */
export const CHANNELS = Object.keys({ instagram: true, facebook: true, tiktok: true, linkedin: true } satisfies Record<Channel, true>) as Channel[];
export const isChannel = (value: unknown): value is Channel => (CHANNELS as unknown[]).includes(value);

const base = "/v1/workspaces/{workspaceId}/social/accounts" as const;

export async function listAccounts(workspaceId: string, signal?: AbortSignal): Promise<SocialAccounts> {
  return unwrap(await api.GET(base, { params: { path: { workspaceId } }, signal }));
}

/** Starts connecting: answers the channel's own sign-in address. */
export async function startConnecting(workspaceId: string, channel: Channel): Promise<string> {
  return unwrap(await api.POST(`${base}/{channel}/connect`, { params: { path: { workspaceId, channel } } })).signInUrl;
}

/** Where the connection started on this channel stands. */
export async function readConnection(workspaceId: string, channel: Channel, signal?: AbortSignal): Promise<SocialConnection> {
  return unwrap(await api.GET(`${base}/{channel}/connection`, { params: { path: { workspaceId, channel } }, signal }));
}

export async function chooseOption(workspaceId: string, channel: Channel, optionId: string): Promise<SocialConnection> {
  return unwrap(await api.POST(`${base}/{channel}/connection/choose`, { params: { path: { workspaceId, channel } }, body: { optionId } }));
}

export async function disconnect(workspaceId: string, channel: Channel): Promise<void> {
  unwrap(await api.DELETE(`${base}/{channel}`, { params: { path: { workspaceId, channel } } }));
}

/** Who may see a TikTok post, as the connected account allows it. */
export async function tiktokAudiences(workspaceId: string, signal?: AbortSignal): Promise<string[]> {
  return unwrap(await api.GET(`${base}/tiktok/options`, { params: { path: { workspaceId } }, signal })).audiences;
}

export async function setTiktokChoices(workspaceId: string, body: TiktokChoices): Promise<SocialAccount> {
  return unwrap(await api.PUT(`${base}/tiktok/choices`, { params: { path: { workspaceId } }, body }));
}

export type StoreLinks = components["schemas"]["StoreLinksDto"];

/** The store's links to copy, one per channel (commerce/tracked-links.md), for a campaign or for none. */
export async function storeLinks(workspaceId: string, campaignId: string | null, signal?: AbortSignal): Promise<StoreLinks> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/store-links", { params: { path: { workspaceId }, query: { campaignId: campaignId ?? undefined } }, signal }));
}

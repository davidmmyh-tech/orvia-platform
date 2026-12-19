import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the analytics module (social-analytics.md, Routes). Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type Overview = Schemas["AnalyticsOverviewDto"];
export type Tile = Schemas["AnalyticsTileDto"];
export type TileMetric = Schemas["AnalyticsTileMetric"];
export type ChannelState = Schemas["AnalyticsChannelDto"];
export type Patterns = Schemas["AnalyticsPatternsDto"];
export type AnalyticsPost = Schemas["AnalyticsPostDto"];
export type PostsPage = Schemas["AnalyticsPostsPageDto"];
export type PostDetail = Schemas["AnalyticsPostDetailDto"];
export type Comments = Schemas["AnalyticsCommentsDto"];
export type Comment = Schemas["AnalyticsCommentDto"];
export type Audience = Schemas["AnalyticsAudienceDto"];
export type AudienceKind = Schemas["AudienceKind"];
export type Campaigns = Schemas["AnalyticsCampaignsDto"];
export type CampaignDetail = Schemas["AnalyticsCampaignDto"];
export type Range = Schemas["AnalyticsRangeDto"];
export type Channel = Schemas["PostChannel"];
export type Period = Schemas["AnalyticsPeriod"];
export type PostSort = Schemas["AnalyticsPostSort"];
export type SortOrder = Schemas["SortOrder"];
export type PostKind = Schemas["ChannelPostKind"];
export type RateBase = Schemas["AnalyticsRateBase"];

/** The days and the channel every reading route takes: a named period, or two days of the person's own. */
export type Scope = { period?: Period; from?: string; to?: string; channel?: Channel };

const base = "/v1/workspaces/{workspaceId}/analytics" as const;

export async function readOverview(workspaceId: string, scope: Scope, signal?: AbortSignal): Promise<Overview> {
  return unwrap(await api.GET(`${base}/overview`, { params: { path: { workspaceId }, query: scope }, signal }));
}

/** `utcOffsetMinutes`: the person's time, so the weekdays and hours are theirs. */
export async function readPatterns(workspaceId: string, scope: Scope, utcOffsetMinutes: number, signal?: AbortSignal): Promise<Patterns> {
  return unwrap(await api.GET(`${base}/patterns`, { params: { path: { workspaceId }, query: { ...scope, utcOffsetMinutes } }, signal }));
}

export async function listPosts(workspaceId: string, query: Scope & { campaignId?: string; sort?: PostSort; order?: SortOrder; cursor?: string }, signal?: AbortSignal): Promise<PostsPage> {
  return unwrap(await api.GET(`${base}/posts`, { params: { path: { workspaceId }, query }, signal }));
}

export async function readPost(workspaceId: string, channelPostId: string, signal?: AbortSignal): Promise<PostDetail> {
  return unwrap(await api.GET(`${base}/posts/{channelPostId}`, { params: { path: { workspaceId, channelPostId } }, signal }));
}

/** A post we published, by our own post's id. */
export async function readOwnPost(workspaceId: string, postId: string, signal?: AbortSignal): Promise<AnalyticsPost> {
  return unwrap(await api.GET(`${base}/own-posts/{postId}`, { params: { path: { workspaceId, postId } }, signal }));
}

export async function readComments(workspaceId: string, channelPostId: string, cursor?: string, signal?: AbortSignal): Promise<Comments> {
  return unwrap(await api.GET(`${base}/posts/{channelPostId}/comments`, { params: { path: { workspaceId, channelPostId }, query: { cursor } }, signal }));
}

export async function readAudience(workspaceId: string, channel: Channel, signal?: AbortSignal): Promise<Audience> {
  return unwrap(await api.GET(`${base}/audience`, { params: { path: { workspaceId }, query: { channel } }, signal }));
}

export async function listCampaigns(workspaceId: string, scope: Scope, signal?: AbortSignal): Promise<Campaigns> {
  return unwrap(await api.GET(`${base}/campaigns`, { params: { path: { workspaceId }, query: scope }, signal }));
}

export async function readCampaign(workspaceId: string, campaignId: string, signal?: AbortSignal): Promise<CampaignDetail> {
  return unwrap(await api.GET(`${base}/campaigns/{campaignId}`, { params: { path: { workspaceId, campaignId } }, signal }));
}

/** Asks the worker to read the channels now. Answers when it may be asked again. */
export async function refresh(workspaceId: string): Promise<string> {
  return unwrap(await api.POST(`${base}/refresh`, { params: { path: { workspaceId } } })).refreshAt;
}

/** Asks for a channel's failed history again. */
export async function importAgain(workspaceId: string, channel: Channel): Promise<void> {
  unwrap(await api.POST(`${base}/channels/{channel}/import`, { params: { path: { workspaceId, channel } } }));
}

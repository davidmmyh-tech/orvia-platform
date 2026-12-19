import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the campaigns module. Hooks and queries call these, never `api` directly. */

export type CampaignList = components["schemas"]["CampaignListDto"];
export type Campaign = components["schemas"]["CampaignDto"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const inCampaign = (workspaceId: string, campaignId: string) => ({
  params: { path: { workspaceId, campaignId } },
});

export async function listCampaigns(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<CampaignList> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/campaigns", { ...at(workspaceId), signal }),
  );
}

export async function getCampaign(
  workspaceId: string,
  campaignId: string,
  signal?: AbortSignal,
): Promise<Campaign> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/campaigns/{campaignId}", {
      ...inCampaign(workspaceId, campaignId),
      signal,
    }),
  );
}

/** A new campaign from a goal; its chat starts empty. */
export async function startCampaign(workspaceId: string, goal: string): Promise<Campaign> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/campaigns", { ...at(workspaceId), body: { goal } }),
  );
}

/** The working summary as the person wants the team to read it. */
export async function correctSummary(
  workspaceId: string,
  campaignId: string,
  summary: string,
): Promise<Campaign> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/campaigns/{campaignId}/summary", {
      ...inCampaign(workspaceId, campaignId),
      body: { summary },
    }),
  );
}

export async function deleteCampaign(workspaceId: string, campaignId: string): Promise<void> {
  unwrap(
    await api.DELETE("/v1/workspaces/{workspaceId}/campaigns/{campaignId}", {
      ...inCampaign(workspaceId, campaignId),
    }),
  );
}

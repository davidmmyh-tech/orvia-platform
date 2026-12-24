import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for a store's own domain (sites/own-domains.md). Every one answers how it stands now. */

type Schemas = components["schemas"];
export type OwnDomain = Schemas["OwnDomainDto"];
export type ConnectedDomain = Schemas["ConnectedDomainDto"];
export type DomainRecord = Schemas["DomainRecordDto"];
export type DomainStatus = Schemas["StoreDomainStatus"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });

export async function getOwnDomain(workspaceId: string, signal?: AbortSignal): Promise<OwnDomain> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/domain", { ...at(workspaceId), signal }),
  );
}

export async function connectDomain(workspaceId: string, hostname: string): Promise<OwnDomain> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/store/domain", {
      ...at(workspaceId),
      body: { hostname },
    }),
  );
}

/** Looks for the records now. A domain that was given up starts again. */
export async function checkDomain(workspaceId: string): Promise<OwnDomain> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/store/domain/check", at(workspaceId)));
}

export async function removeDomain(workspaceId: string): Promise<OwnDomain> {
  return unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/store/domain", at(workspaceId)));
}

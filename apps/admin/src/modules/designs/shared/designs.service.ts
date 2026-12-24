/** API calls of the admin's custom design views (sites/custom-designs.md), with their reads' cache keys. */
import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, API_URL, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type DesignStatus = Schemas["DesignRequestStatus"];
export type StaffDesignRequests = Schemas["StaffDesignRequestsDto"];
export type StaffDesignRequestRow = Schemas["StaffDesignRequestRowDto"];
export type StaffDesignRequest = Schemas["StaffDesignRequestDto"];
export type DesignSettings = Schemas["DesignSettingsDto"];
export type TemplateGrants = Schemas["TemplateGrantsDto"];
export type AcceptDesignBody = Schemas["AcceptDesignDto"];

const one = (requestId: string) => ({ params: { path: { requestId } } });

export async function listDesignRequests(
  status: DesignStatus | undefined,
  signal?: AbortSignal,
): Promise<StaffDesignRequests> {
  return unwrap(
    await api.GET("/v1/admin/design-requests", { params: { query: { status } }, signal }),
  );
}

export async function getDesignRequest(
  requestId: string,
  signal?: AbortSignal,
): Promise<StaffDesignRequest> {
  return unwrap(
    await api.GET("/v1/admin/design-requests/{requestId}", { ...one(requestId), signal }),
  );
}

export async function reviewDesign(requestId: string): Promise<StaffDesignRequest> {
  return unwrap(await api.POST("/v1/admin/design-requests/{requestId}/review", one(requestId)));
}

export async function acceptDesign(
  requestId: string,
  body: AcceptDesignBody,
): Promise<StaffDesignRequest> {
  return unwrap(
    await api.POST("/v1/admin/design-requests/{requestId}/accept", { ...one(requestId), body }),
  );
}

export async function declineDesign(
  requestId: string,
  reason: string,
): Promise<StaffDesignRequest> {
  return unwrap(
    await api.POST("/v1/admin/design-requests/{requestId}/decline", {
      ...one(requestId),
      body: { reason },
    }),
  );
}

export async function releaseDesign(
  requestId: string,
  templateKey: string,
): Promise<StaffDesignRequest> {
  return unwrap(
    await api.POST("/v1/admin/design-requests/{requestId}/release", {
      ...one(requestId),
      body: { templateKey },
    }),
  );
}

export async function getDesignSettings(signal?: AbortSignal): Promise<DesignSettings> {
  return unwrap(await api.GET("/v1/admin/designs/settings", { signal }));
}

export async function setDesignPrice(
  price: number | null,
  revision: number,
): Promise<DesignSettings> {
  return unwrap(await api.PUT("/v1/admin/designs/settings/price", { body: { price, revision } }));
}

export async function getTemplateGrants(
  accountId: string,
  signal?: AbortSignal,
): Promise<TemplateGrants> {
  return unwrap(
    await api.GET("/v1/admin/customer-accounts/{accountId}/template-grants", {
      params: { path: { accountId } },
      signal,
    }),
  );
}

export async function giveTemplateGrant(
  accountId: string,
  templateKey: string,
): Promise<TemplateGrants> {
  return unwrap(
    await api.PUT("/v1/admin/customer-accounts/{accountId}/template-grants/{templateKey}", {
      params: { path: { accountId, templateKey } },
    }),
  );
}

export async function revokeTemplateGrant(
  accountId: string,
  templateKey: string,
  reason: string,
): Promise<TemplateGrants> {
  return unwrap(
    await api.DELETE("/v1/admin/customer-accounts/{accountId}/template-grants/{templateKey}", {
      params: { path: { accountId, templateKey } },
      body: { reason },
    }),
  );
}

/** A reference picture of a request, read with the staff session cookie. */
export const designPictureUrl = (requestId: string, fileId: string, thumbnail = true): string =>
  `${API_URL}/v1/admin/design-requests/${requestId}/pictures/${fileId}${thumbnail ? "?variant=thumbnail" : ""}`;

export const designsKey = ["design-requests"] as const;
export const designRequestsQuery = (status: DesignStatus | undefined) =>
  queryOptions({
    queryKey: [...designsKey, "list", status ?? "open"],
    queryFn: ({ signal }) => listDesignRequests(status, signal),
  });
export const designRequestQuery = (requestId: string) =>
  queryOptions({
    queryKey: [...designsKey, "one", requestId],
    queryFn: ({ signal }) => getDesignRequest(requestId, signal),
  });
export const designSettingsQuery = queryOptions({
  queryKey: [...designsKey, "settings"],
  queryFn: ({ signal }) => getDesignSettings(signal),
});
export const templateGrantsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["customer-accounts", accountId, "template-grants"],
    queryFn: ({ signal }) => getTemplateGrants(accountId, signal),
  });

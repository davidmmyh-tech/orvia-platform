/** API calls of a store's custom design requests (sites/custom-designs.md). */
import type { components } from "@orvistra/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type Designs = Schemas["DesignsDto"];
export type DesignRequest = Schemas["DesignRequestDto"];
export type DesignRequestStatus = Schemas["DesignRequestStatus"];
export type DesignReference = Schemas["DesignReferenceDto"];
export type DesignReferenceInput = Schemas["DesignReferenceInputDto"];
export type NewDesignRequest = Schemas["CreateDesignRequestDto"];
export type DesignChanges = Schemas["RequestDesignChangesDto"];
export type DesignPayment = Schemas["DesignPaymentDto"];
export type DesignPage = NewDesignRequest["pages"][number];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const one = (workspaceId: string, requestId: string) => ({
  params: { path: { workspaceId, requestId } },
});

export async function listDesigns(workspaceId: string, signal?: AbortSignal): Promise<Designs> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/design-requests", { ...at(workspaceId), signal }),
  );
}

/** A reference picture, kept apart until a request names it. Returns its id. */
export async function uploadDesignPicture(workspaceId: string, file: File): Promise<string> {
  const { pictureId } = unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/design-requests/pictures", {
      ...at(workspaceId),
      body: {},
      bodySerializer: () => {
        const form = new FormData();
        form.append("file", file);
        return form;
      },
    }),
  );
  return pictureId;
}

export async function createDesignRequest(
  workspaceId: string,
  body: NewDesignRequest,
): Promise<DesignRequest> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/design-requests", { ...at(workspaceId), body }),
  );
}

export async function payDesign(
  workspaceId: string,
  requestId: string,
  purchaseKey: string,
): Promise<DesignPayment> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/design-requests/{requestId}/pay", {
      ...one(workspaceId, requestId),
      body: { purchaseKey },
    }),
  );
}

export async function cancelDesign(workspaceId: string, requestId: string): Promise<DesignRequest> {
  return unwrap(
    await api.POST(
      "/v1/workspaces/{workspaceId}/design-requests/{requestId}/cancel",
      one(workspaceId, requestId),
    ),
  );
}

export async function askDesignChanges(
  workspaceId: string,
  requestId: string,
  body: DesignChanges,
): Promise<DesignRequest> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/design-requests/{requestId}/changes", {
      ...one(workspaceId, requestId),
      body,
    }),
  );
}

/** A reference picture of a request, read with the session cookie. */
export function designPictureUrl(
  workspaceId: string,
  requestId: string,
  fileId: string,
  thumbnail = true,
): string {
  return `${API_URL}/v1/workspaces/${workspaceId}/design-requests/${requestId}/pictures/${fileId}${thumbnail ? "?variant=thumbnail" : ""}`;
}

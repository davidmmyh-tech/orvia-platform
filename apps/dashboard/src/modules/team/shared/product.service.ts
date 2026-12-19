import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";
import type { TaskWork } from "./task.service";

/** API calls for asking the Product designer (team-roles.md, The Product designer): what can be asked for now, and the ask itself. */

export type ProductOptions = components["schemas"]["ProductOptionsDto"];
export type ProductMake = components["schemas"]["ProductMake"];

export async function getProductOptions(workspaceId: string, signal?: AbortSignal): Promise<ProductOptions> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/product-work/options", { params: { path: { workspaceId } }, signal }));
}

/** Queues the work: shots need photos and a note; a 3D model needs photos, or the product described in the note. */
export async function askProduct(workspaceId: string, ask: { make: ProductMake; fileIds: string[]; note: string }): Promise<TaskWork> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/product-work", { params: { path: { workspaceId } }, body: ask }));
}

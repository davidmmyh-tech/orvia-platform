import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

// A workspace's files are shared with the library picker: their calls live in lib/files.
export { fileUrl, listFiles, uploadFile } from "@/lib/files/files.service";
export type { FileKind, FilesPage, LogoSlot, PhotoLabel, UploadFields, UploadKind, WorkspaceFile } from "@/lib/files/files.service";

/** API calls of the brand module. Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type Brand = Schemas["BrandDto"];
export type BrandColor = Schemas["BrandColorDto"];
export type BrandColorBody = Schemas["BrandColorInputDto"];
export type BrandFonts = Schemas["BrandFontsDto"];
export type ColorRole = Schemas["BrandColorRole"];
/** What can be changed on a file: any of its name, description and, for a photo, label and product. */
export type FileBody = Schemas["UpdateFileDto"];
export type PhotoBody = Pick<FileBody, "label" | "productId">;

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const fileAt = (workspaceId: string, fileId: string) => ({ params: { path: { workspaceId, fileId } } });
const colorAt = (workspaceId: string, colorId: string) => ({ params: { path: { workspaceId, colorId } } });

export async function getBrand(workspaceId: string, signal?: AbortSignal): Promise<Brand> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/brand", { ...at(workspaceId), signal }));
}

export async function saveFonts(workspaceId: string, body: BrandFonts): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/brand/fonts", { ...at(workspaceId), body }));
}

export async function addColor(workspaceId: string, body: BrandColorBody): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/brand/colors", { ...at(workspaceId), body }));
}

// Sets the main colour, and the accent when there is one, from the main logo: read on the server, no credits.
export async function colorsFromLogo(workspaceId: string): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/brand/colors/from-logo", at(workspaceId)));
}

export async function updateColor(workspaceId: string, colorId: string, body: BrandColorBody): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/brand/colors/{colorId}", { ...colorAt(workspaceId, colorId), body }));
}

export async function removeColor(workspaceId: string, colorId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/brand/colors/{colorId}", colorAt(workspaceId, colorId)));
}

/** A field left out stays as it is; null clears it. */
export async function updateFile(workspaceId: string, fileId: string, body: FileBody): Promise<void> {
  unwrap(await api.PATCH("/v1/workspaces/{workspaceId}/files/{fileId}", { ...fileAt(workspaceId, fileId), body }));
}

/** Saves a file the team made: it stops being temporary and counts in the account's storage. */
export async function keepFile(workspaceId: string, fileId: string): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/files/{fileId}/keep", fileAt(workspaceId, fileId)));
}

export async function removeFile(workspaceId: string, fileId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/files/{fileId}", fileAt(workspaceId, fileId)));
}

/** The workspace's products, to say which one a photo shows. They belong to the brief. */
export async function getProducts(workspaceId: string, signal?: AbortSignal): Promise<{ id: string; name: string }[]> {
  const brief = unwrap(await api.GET("/v1/workspaces/{workspaceId}/brief", { ...at(workspaceId), signal }));
  return brief.products.map((product) => ({ id: product.id, name: product.name }));
}

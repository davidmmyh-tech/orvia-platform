import type { components } from "@orvia/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

/** API calls of the brand module. Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type Brand = Schemas["BrandDto"];
export type BrandColor = Schemas["BrandColorDto"];
export type BrandColorBody = Schemas["BrandColorInputDto"];
export type BrandFonts = Schemas["BrandFontsDto"];
export type ColorRole = Schemas["BrandColorRole"];
export type WorkspaceFile = Schemas["WorkspaceFileDto"];
export type FilesPage = Schemas["WorkspaceFilesPageDto"];
/** The kinds a list can be narrowed to. */
export type FileKind = Exclude<Schemas["WorkspaceFileKind"], "variant">;
export type UploadKind = Schemas["UploadKind"];
export type LogoSlot = Schemas["LogoSlot"];
export type PhotoLabel = Schemas["PhotoLabel"];
export type PhotoBody = Schemas["UpdateFileDto"];

/** What goes with an uploaded file: a logo's slot, or a photo's label and product. */
export type UploadFields = { kind: "logo"; slot: LogoSlot } | { kind: "photo"; label?: PhotoLabel; productId?: string };

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const fileAt = (workspaceId: string, fileId: string) => ({ params: { path: { workspaceId, fileId } } });
const colorAt = (workspaceId: string, colorId: string) => ({ params: { path: { workspaceId, colorId } } });

/**
 * Where the browser reads a file from, for an `<img>`: the API checks the session again there.
 * `thumbnail` is the smaller version, when the file has one.
 */
export function fileUrl(workspaceId: string, file: Pick<WorkspaceFile, "id" | "hasThumbnail">, thumbnail = true): string {
  const variant = thumbnail && file.hasThumbnail ? "?variant=thumbnail" : "";
  return `${API_URL}/v1/workspaces/${workspaceId}/files/${file.id}/content${variant}`;
}

export async function getBrand(workspaceId: string, signal?: AbortSignal): Promise<Brand> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/brand", { ...at(workspaceId), signal }));
}

export async function saveFonts(workspaceId: string, body: BrandFonts): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/brand/fonts", { ...at(workspaceId), body }));
}

export async function addColor(workspaceId: string, body: BrandColorBody): Promise<void> {
  unwrap(await api.POST("/v1/workspaces/{workspaceId}/brand/colors", { ...at(workspaceId), body }));
}

export async function updateColor(workspaceId: string, colorId: string, body: BrandColorBody): Promise<void> {
  unwrap(await api.PUT("/v1/workspaces/{workspaceId}/brand/colors/{colorId}", { ...colorAt(workspaceId, colorId), body }));
}

export async function removeColor(workspaceId: string, colorId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/brand/colors/{colorId}", colorAt(workspaceId, colorId)));
}

export async function listFiles(
  workspaceId: string,
  query: { kind?: FileKind; page?: number },
  signal?: AbortSignal,
): Promise<FilesPage> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/files", { params: { path: { workspaceId }, query }, signal }),
  );
}

/** Sends one file as a form: the API reads the bytes itself, whatever the browser says they are. */
export async function uploadFile(workspaceId: string, fields: UploadFields, file: File): Promise<WorkspaceFile> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/files", {
      ...at(workspaceId),
      // The generated body type describes the form's parts; the bytes go as a File.
      body: { ...fields, file } as unknown as Schemas["UploadFileBodyDto"],
      bodySerializer: (body) => {
        const form = new FormData();
        for (const [name, value] of Object.entries(body as Record<string, string | File | undefined>))
          if (value !== undefined && name !== "file") form.append(name, value);
        // The file last: the API reads the fields before the bytes.
        form.append("file", file);
        return form;
      },
    }),
  );
}

export async function updatePhoto(workspaceId: string, fileId: string, body: PhotoBody): Promise<void> {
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

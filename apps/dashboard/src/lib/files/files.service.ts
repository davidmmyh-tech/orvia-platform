/**
 * API calls for a workspace's files (files-and-storage.md), used by the brand pages and by the
 * library picker any module opens. Hooks and queries call these, never `api` directly.
 */
import type { components } from "@orvistra/api-client";
import { api, API_URL, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type WorkspaceFile = Schemas["WorkspaceFileDto"];
export type FilesPage = Schemas["WorkspaceFilesPageDto"];
/** The kinds a list can be narrowed to. */
export type FileKind = Exclude<Schemas["WorkspaceFileKind"], "variant" | "channel_picture" | "chat_picture" | "support_picture" | "design_reference">;
export type UploadKind = Schemas["UploadKind"];
export type LogoSlot = Schemas["LogoSlot"];
export type PhotoLabel = Schemas["PhotoLabel"];

/** What goes with an uploaded file: a logo's slot, or a photo's label and product. */
export type UploadFields =
  | { kind: "logo"; slot: LogoSlot }
  | { kind: "photo"; label?: PhotoLabel; productId?: string };

/**
 * Where the browser reads a file from, for an `<img>`: the API checks the session again there, so
 * the address opens nothing for anyone else. `thumbnail` is the smaller version, when the file has one.
 */
export function fileUrl(
  workspaceId: string,
  file: Pick<WorkspaceFile, "id" | "hasThumbnail">,
  thumbnail = true,
): string {
  const variant = thumbnail && file.hasThumbnail ? "?variant=thumbnail" : "";
  return `${API_URL}/v1/workspaces/${workspaceId}/files/${file.id}/content${variant}`;
}

export async function listFiles(
  workspaceId: string,
  query: { kind?: FileKind; pictures?: "1"; q?: string; page?: number },
  signal?: AbortSignal,
): Promise<FilesPage> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/files", {
      params: { path: { workspaceId }, query },
      signal,
    }),
  );
}

/** Sends one file as a form: the API reads the bytes itself, whatever the browser says they are. */
export async function uploadFile(
  workspaceId: string,
  fields: UploadFields,
  file: File,
): Promise<WorkspaceFile> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/files", {
      params: { path: { workspaceId } },
      // The generated body type describes the form's parts; the bytes go as a File.
      body: { ...fields, file } as unknown as Schemas["UploadFileBodyDto"],
      bodySerializer: (body) => {
        const form = new FormData();
        for (const [name, value] of Object.entries(
          body as Record<string, string | File | undefined>,
        ))
          if (value !== undefined && name !== "file") form.append(name, value);
        // The file last: the API reads the fields before the bytes.
        form.append("file", file);
        return form;
      },
    }),
  );
}

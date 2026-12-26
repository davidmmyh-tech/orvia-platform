import type { LogoSlot, PhotoLabel } from "@/generated/prisma/enums";

/**
 * Rules for a workspace's files (docs/features/files-and-storage.md). Pure: no database, no disk.
 */

/** The largest upload: 10 MB, logos too. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** The longest side of a thumbnail, in pixels. */
export const THUMBNAIL_SIDE = 480;

/** The most pixels an image may hold (about 50 megapixels): a small file can still decode to a huge picture. */
export const MAX_IMAGE_PIXELS = 50_000_000;

/** What a person uploads. The team's own files (designs, 3D models) are made, not uploaded. */
export const UPLOAD_KINDS = ["logo", "photo"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

/** The two logos a workspace keeps: the main one, and one for dark backgrounds. */
export const LOGO_SLOTS = ["uploaded", "main", "dark"] as const satisfies readonly LogoSlot[];
/** The brand's two logos, which the Designer draws from the uploaded one (brand-assets.md). */
export const LOGO_VARIANTS = ["main", "dark"] as const satisfies readonly LogoSlot[];
type Logos<T> = Record<LogoSlot, T | null>;
/** The logo to read from (its colours, the fonts that suit it, a redraw): the uploaded one, else the main one of a brand that has no upload. */
export const logoToRead = <T>(logos: Logos<T>): T | null => logos.uploaded ?? logos.main;
/** The logo a page shows where the brand's main logo goes: the main one, and until there is one, the uploaded one. */
export const logoToShow = <T>(logos: Logos<T>): T | null => logos.main ?? logos.uploaded;

/** What a photo shows. */
export const PHOTO_LABELS = ["product", "lifestyle", "team"] as const satisfies readonly PhotoLabel[];

/** The longest side of a picture copied from a channel (social-analytics.md, Pictures), in pixels. */
export const CHANNEL_PICTURE_SIDE = 1080;

/** Kinds a person never sees among their files, and can neither save nor delete: a variant comes with its file, a channel's picture with its channel, a chat's picture with its line. */
export const HIDDEN_KINDS = ["variant", "channel_picture", "chat_picture", "support_picture", "design_reference"] as const;

/** The longest side of a picture sent in a store's chat (sites/messages.md) or in support (support-chat.md), in pixels: enough to see a damage or a label. */
export const CHAT_PICTURE_SIDE = 1600;

/** The kinds that are pictures: what a model can read and a message can carry. A 3D model is not one, nor a video. */
export const PICTURE_KINDS = ["logo", "photo", "generated_design"] as const;

/** The kinds that are 3D models: what a template's model setting names (a GLB file the team made). */
export const MODEL_KINDS = ["generated_model"] as const;

/** The kinds that are videos: what a post sends and a store's video setting names (an MP4 file the team made, docs/features/videos.md). */
export const VIDEO_KINDS = ["generated_video"] as const;

/** Whether a role of the team made the file with a model, rather than a person uploading it: what a channel that labels such media is told (docs/features/social-publishing.md). */
export const madeByModel = (kind: string): boolean => kind.startsWith("generated_");

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** Logos keep their transparency: PNG or WebP, no JPEG and no SVG. */
export const ACCEPTED_TYPES: Record<UploadKind, readonly ImageType[]> = {
  logo: ["image/png", "image/webp"],
  photo: ["image/jpeg", "image/png", "image/webp"],
};

export const FILE_EXTENSION: Record<ImageType, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** The variants a file can be asked for. */
export const FILE_VARIANTS = ["thumbnail"] as const;
export type FileVariant = (typeof FILE_VARIANTS)[number];

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0): boolean => bytes.length >= offset + signature.length && signature.every((byte, index) => bytes[offset + index] === byte);

/**
 * What an image is, read from its first bytes. Never from its name or from what the browser said:
 * a renamed file is still what its content says. Null: not an image we take.
 */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // RIFF....WEBP
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Where a file's blob lives: built from ids only, so a person's file name never reaches the disk. */
export const storageKeyOf = (workspaceId: string, fileId: string, type: ImageType): string => `workspaces/${workspaceId}/${fileId}.${FILE_EXTENSION[type]}`;

/** Days a file the team made waits to be saved before it is deleted, until staff set another number (decided 2026-12-15). */
export const DEFAULT_MADE_FILE_KEEP_DAYS = 4;
export const MAX_MADE_FILE_KEEP_DAYS = 365;
/** When a file made now is deleted unless it is saved. Pure. */
export const madeFileExpiry = (now: Date, keepDays: number): Date => new Date(now.getTime() + keepDays * 24 * 60 * 60 * 1000);

/** What the team makes: a picture in one of the image types, a 3D model as a GLB file, or a video as an MP4 file. */
export const GLB_TYPE = "model/gltf-binary";
export const VIDEO_TYPE = "video/mp4";
export type MadeType = ImageType | typeof GLB_TYPE | typeof VIDEO_TYPE;
const MADE_EXTENSION: Record<MadeType, string> = { ...FILE_EXTENSION, [GLB_TYPE]: "glb", [VIDEO_TYPE]: "mp4" };
/** The largest video the team makes that is kept: 200 MB, far above what 30 seconds take. */
export const MAX_MADE_VIDEO_BYTES = 200 * 1024 * 1024;
/** Whether the bytes open as an MP4 file: after four bytes of length, its first box is `ftyp`. Read from the content, like an image's type. */
export const isMp4 = (bytes: Uint8Array): boolean => bytes.length >= 12 && startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4);
export const isImageType = (type: string): type is ImageType => (IMAGE_TYPES as readonly string[]).includes(type);

/** Where a made file's blob lives: the same folder as uploads, from ids only. */
export const madeKeyOf = (workspaceId: string, fileId: string, type: MadeType): string => `workspaces/${workspaceId}/${fileId}.${MADE_EXTENSION[type]}`;

/** Every blob of a workspace is under this. */
export const workspacePrefix = (workspaceId: string): string => `workspaces/${workspaceId}/`;

/** The longest name and description a file carries, in characters. */
export const FILE_NAME_MAX = 120;
export const FILE_DESCRIPTION_MAX = 500;

/**
 * A file name safe to show and to put in a download header: the last path segment, control
 * characters and quotes removed, at most FILE_NAME_MAX characters. Its letters stay as they are in any
 * script (Arabic included), in one composed form (NFC), and the cut never splits a character.
 * Null when nothing is left.
 */
export function cleanFileName(name: string | undefined | null): string | null {
  if (!name) return null;
  const last = name.normalize("NFC").split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const cleaned = Array.from(last.replace(/[\u0000-\u001f\u007f-\u009f"<>|:*?]/g, "").trim()).slice(0, FILE_NAME_MAX).join("").trim();
  return cleaned === "" || cleaned === "." || cleaned === ".." ? null : cleaned;
}

/** The longest name given to a file the team made: a title, not a sentence. */
const MADE_NAME_MAX = 60;

/** The name of a file the team made, from its title or from what was asked for: one line, cut between words. Null when there is nothing to name it by. */
export function madeFileName(said: string | undefined | null): string | null {
  const line = (said ?? "").replace(/[\\/]/g, "-").replace(/[*_#`]/g, "").replace(/\s+/g, " ").trim();
  if (line.length <= MADE_NAME_MAX) return cleanFileName(line.replace(/[.\s]+$/, ""));
  const cut = line.slice(0, MADE_NAME_MAX + 1);
  return cleanFileName(cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : MADE_NAME_MAX).replace(/[\s,;:.-]+$/, ""));
}

/**
 * The name a download gets: the file's name without its extension, with the stored type's
 * extension; or the id. Only what looks like an extension is taken off: a name a person typed
 * ("Spring 2.5 offer") keeps its dot.
 */
export function downloadName(originalName: string | null, fileId: string, type: string): string {
  const extension = MADE_EXTENSION[type as MadeType] ?? "bin";
  const stem = originalName?.replace(/\.[A-Za-z][A-Za-z0-9]{0,4}$/, "").trim();
  return `${stem || fileId}.${extension}`;
}

/** A thumbnail's size: the longest side brought down to THUMBNAIL_SIDE, never up. */
export function thumbnailSize(width: number, height: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= THUMBNAIL_SIDE) return { width, height };
  const scale = THUMBNAIL_SIDE / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** A part of a file, by its first and last byte, both counted from 0 and both included. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * The part of a file a request's `Range` header asks for, in a file of `sizeBytes`: `bytes=a-b`,
 * `bytes=a-` (to the end) or `bytes=-n` (the last n), the end cut to the file's. Null: no header, or
 * one that is not understood or asks for several parts, which is answered with the whole file as if
 * it were not there. `unsatisfiable`: it starts past the end of the file, or asks for no byte.
 */
export function parseRange(header: string | undefined | null, sizeBytes: number): ByteRange | "unsatisfiable" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec((header ?? "").trim());
  if (!match || (match[1] === "" && match[2] === "")) return null;
  const [first, last] = [match[1] === "" ? null : Number(match[1]), match[2] === "" ? null : Number(match[2])];
  if ((first !== null && !Number.isSafeInteger(first)) || (last !== null && !Number.isSafeInteger(last))) return null;
  if (first === null) {
    // The last n bytes.
    if (last === 0 || sizeBytes === 0) return "unsatisfiable";
    return { start: Math.max(0, sizeBytes - last!), end: sizeBytes - 1 };
  }
  // An end before its start is not a range: the header is ignored.
  if (last !== null && last < first) return null;
  if (first >= sizeBytes) return "unsatisfiable";
  return { start: first, end: last === null ? sizeBytes - 1 : Math.min(last, sizeBytes - 1) };
}

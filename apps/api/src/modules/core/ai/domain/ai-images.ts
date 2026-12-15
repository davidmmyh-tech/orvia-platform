/**
 * Makes what is sent to a text model out of stored pictures (docs/features/ai-and-chat.md, Pictures):
 * a smaller, clean copy of each, held for by its pixels. The sizes and the token estimate are in
 * ai-image-rules; this file does the image work.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { TextImage } from "@/infra/providers/ai/text-model.port";
import { type AiImageDetail, aiImageSize, DEFAULT_AI_IMAGE_DETAIL, estimateImageTokens } from "./ai-image-rules";

/** A picture ready to send, and the input tokens it is held for. */
export interface PreparedImage {
  image: TextImage;
  tokens: number;
}

/** The same picture given twice is sent, and paid for, once. */
export function withoutRepeats(pictures: Buffer[]): Buffer[] {
  const seen = new Set<string>();
  return pictures.filter((bytes) => {
    const hash = createHash("sha256").update(bytes).digest("hex");
    return seen.has(hash) ? false : (seen.add(hash), true);
  });
}

/** Thrown when the bytes are not a picture that can be decoded. */
export class UnreadableAiImage extends Error {
  constructor(cause: unknown) {
    super("The picture could not be read", { cause });
    this.name = "UnreadableAiImage";
  }
}

/**
 * Makes the copy of a picture that is sent to the model: turned the way its metadata says, brought
 * down to the size in ai-image-rules (fewer pixels, fewer tokens), and encoded again as a compact
 * JPEG on white (fewer bytes to send), which also drops the camera's metadata, the location above
 * all. The stored file is not changed.
 */
export async function prepareAiImage(bytes: Buffer, detail: AiImageDetail = DEFAULT_AI_IMAGE_DETAIL): Promise<PreparedImage> {
  try {
    const source = sharp(bytes, { failOn: "error" }).rotate();
    const { width, height } = await source.metadata();
    if (!width || !height) throw new Error("no size");
    const size = aiImageSize(width, height, detail);
    const { data, info } = await source.resize({ width: size.width, height: size.height, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    return { image: { mimeType: "image/jpeg", data }, tokens: estimateImageTokens(info.width, info.height) };
  } catch (error) {
    throw new UnreadableAiImage(error);
  }
}

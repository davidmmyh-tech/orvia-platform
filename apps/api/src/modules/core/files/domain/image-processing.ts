import { createHash } from "node:crypto";
import sharp from "sharp";
import { type ImageType, MAX_IMAGE_PIXELS, thumbnailSize } from "./file-rules";

export interface ProcessedImage {
  bytes: Buffer;
  type: ImageType;
  width: number;
  height: number;
  sha256: string;
}

/** Thrown when the bytes are not a picture that can be decoded (damaged, too many pixels, not what it claims). */
export class UnreadableImage extends Error {
  constructor(cause: unknown) {
    super("The image could not be read", { cause });
    this.name = "UnreadableImage";
  }
}

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/**
 * Reads a picture the team made and makes its thumbnail. The picture itself is kept as it came: it
 * has no camera metadata to drop, and encoding it again would only lose quality.
 */
export async function describeImage(input: Buffer): Promise<{ width: number; height: number; sha256: string; thumbnail: ProcessedImage }> {
  try {
    const source = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" });
    const { width, height } = await source.metadata();
    if (!width || !height) throw new Error("no size");
    const size = thumbnailSize(width, height);
    const small = await source.clone().resize({ width: size.width, height: size.height, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    return { width, height, sha256: sha256(input), thumbnail: { bytes: small.data, type: "image/webp", width: small.info.width, height: small.info.height, sha256: sha256(small.data) } };
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * Re-encodes an upload and makes its thumbnail. Re-encoding drops everything that is not the
 * picture: the camera's metadata, and the location above all. The picture is turned the way its
 * metadata said first, so it still looks right without it. Only the first frame of an animation is kept.
 */
export async function processImage(input: Buffer, type: ImageType): Promise<{ original: ProcessedImage; thumbnail: ProcessedImage }> {
  try {
    const source = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).rotate();
    const encoded = type === "image/jpeg" ? source.clone().jpeg({ quality: 90, mozjpeg: true }) : type === "image/png" ? source.clone().png({ compressionLevel: 9 }) : source.clone().webp({ quality: 90 });
    const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
    const size = thumbnailSize(info.width, info.height);
    const small = await source.clone().resize({ width: size.width, height: size.height, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    return {
      original: { bytes: data, type, width: info.width, height: info.height, sha256: sha256(data) },
      thumbnail: { bytes: small.data, type: "image/webp", width: small.info.width, height: small.info.height, sha256: sha256(small.data) },
    };
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * A picture from somewhere else (a channel), made ours: encoded again as WebP, which drops its
 * metadata, turned the way that metadata said, and brought down to `side` on its longest side.
 */
export async function shrinkImage(input: Buffer, side: number): Promise<{ original: ProcessedImage; thumbnail: ProcessedImage }> {
  try {
    const source = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).rotate();
    const { data, info } = await source.clone().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
    const size = thumbnailSize(info.width, info.height);
    const small = await source.clone().resize({ width: size.width, height: size.height, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    return {
      original: { bytes: data, type: "image/webp", width: info.width, height: info.height, sha256: sha256(data) },
      thumbnail: { bytes: small.data, type: "image/webp", width: small.info.width, height: small.info.height, sha256: sha256(small.data) },
    };
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * A picture as a JPEG, for somewhere that takes no other type or no file this large. Anything
 * see-through is laid on white, as JPEG has no transparency.
 */
export async function asJpeg(input: Buffer, quality: number): Promise<Buffer> {
  try {
    return await sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).flatten({ background: "#ffffff" }).jpeg({ quality, mozjpeg: true }).toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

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

/** How much of a picture may be cut off to fill a shape, as a share of its side: a shape this close is filled, as no edge would be seen to go. */
const CUT_AT_MOST = 0.02;
/** How even an edge of a picture is to be carried on as one colour: the spread of each channel along it (0 to 255). A studio ground is within it, a room or a table is not. */
const EVEN_EDGE = 9;

/**
 * A picture placed whole in a shape, as a JPEG of exactly `width` by `height` (a video's clips must
 * all have the video's size): nothing of it is stretched or cut off, since cutting around the
 * centre took a product's sides out of its own video (seen 2026-12-26). The room left at two sides
 * is plain image work, and shows nothing that was not in the picture: its own edge's colour where
 * that edge is even (a product on a plain ground), else the same picture enlarged and blurred
 * behind it. A picture whose shape is nearly the one asked for fills it. Turned the way its camera
 * held it; anything see-through is laid on white.
 */
export async function fitToShape(input: Buffer, width: number, height: number): Promise<Buffer> {
  try {
    const source = await sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).rotate().flatten({ background: "#ffffff" }).toColourspace("srgb").png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
    const jpeg = (picture: ReturnType<typeof sharp>) => picture.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    const ratio = source.info.width / source.info.height / (width / height);
    if (1 - Math.min(ratio, 1 / ratio) <= CUT_AT_MOST) return await jpeg(sharp(source.data).resize({ width, height, fit: "cover", position: "centre" }));

    const { data: whole, info } = await sharp(source.data).resize({ width, height, fit: "inside" }).png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
    const left = Math.floor((width - info.width) / 2);
    const top = Math.floor((height - info.height) / 2);
    // The two edges the room is left at: above and below, or at the sides.
    const sides = info.width < width;
    const strip = Math.max(2, Math.round((sides ? info.width : info.height) * 0.01));
    const edge = async (last: boolean) => {
      const at = sides ? { left: last ? info.width - strip : 0, top: 0, width: strip, height: info.height } : { left: 0, top: last ? info.height - strip : 0, width: info.width, height: strip };
      const { channels } = await sharp(await sharp(whole).extract(at).png().toBuffer()).stats();
      return { even: channels.slice(0, 3).every((channel) => channel.stdev <= EVEN_EDGE), colour: { r: Math.round(channels[0]!.mean), g: Math.round((channels[1] ?? channels[0]!).mean), b: Math.round((channels[2] ?? channels[0]!).mean) } };
    };
    const [first, second] = [await edge(false), await edge(true)];
    const over = { input: whole, left, top };
    if (first.even && second.even) {
      // Each side goes on in its own edge's colour.
      const half = sides ? { width: width - Math.floor(width / 2), height, left: Math.floor(width / 2), top: 0 } : { width, height: height - Math.floor(height / 2), left: 0, top: Math.floor(height / 2) };
      const other = await sharp({ create: { width: half.width, height: half.height, channels: 3, background: second.colour } }).png().toBuffer();
      return await jpeg(sharp({ create: { width, height, channels: 3, background: first.colour } }).composite([{ input: other, left: half.left, top: half.top }, over]));
    }
    const behind = await sharp(source.data).resize({ width, height, fit: "cover", position: "centre" }).blur(Math.max(8, Math.round(Math.min(width, height) / 18))).png({ compressionLevel: 1 }).toBuffer();
    return await jpeg(sharp(behind).composite([over]));
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/** One copy made for a public page: its bytes and the size it came out at. */
export interface PublicCopy {
  bytes: Buffer;
  width: number;
  height: number;
}

/** A picture at each of these widths, as WebP, never enlarged (docs/features/sites/pictures.md). Plain resizing: no model is asked. */
export async function webpAtWidths(input: Buffer, widths: readonly number[]): Promise<Map<number, PublicCopy>> {
  try {
    const source = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).rotate();
    const copies = new Map<number, PublicCopy>();
    for (const width of widths) {
      const { data, info } = await source.clone().resize({ width, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      copies.set(width, { bytes: data, width: info.width, height: info.height });
    }
    return copies;
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * Where a business's logo sits on a picture made for it (plan-and-tasks.md, The Designer's
 * pictures): at the top, in a box of these shares of the picture's sides, this far from its edges
 * (a share of its shorter side). One size, and one side for a whole set (`LogoSide`: the edge its
 * words keep), so a set reads as one.
 */
export const LOGO_MARK = { width: 0.2, height: 0.1, margin: 0.06 } as const;
export type LogoSide = "left" | "centre" | "right";

/** What a story or a reel's own buttons and name cover at the top and the bottom of a tall picture, as shares of its height. */
const TALL_COVERED = { top: 0.14, bottom: 0.2 } as const;
/** How far what is put on a picture stays from its edges, in pixels: the same on every side, and clear of the app's own buttons on a tall one. */
export function postSpace(width: number, height: number): { edge: number; top: number; bottom: number } {
  const edge = Math.round(Math.min(width, height) * LOGO_MARK.margin);
  const tall = height > width * 1.6;
  return { edge, top: tall ? Math.round(height * TALL_COVERED.top) : edge, bottom: tall ? Math.round(height * TALL_COVERED.bottom) : edge };
}

/** The box a logo is fitted in, on a picture of this size. */
export function logoSpot(width: number, height: number, side: LogoSide): { left: number; top: number; width: number; height: number } {
  const space = postSpace(width, height);
  const box = { width: Math.round(width * LOGO_MARK.width), height: Math.round(height * LOGO_MARK.height) };
  return { ...box, top: space.top, left: side === "left" ? space.edge : side === "right" ? width - space.edge - box.width : Math.round((width - box.width) / 2) };
}

/** A logo fitted in its box, against the box's own edge (`side`), as a layer of a picture. */
export async function logoLayer(mark: Buffer, spot: { left: number; top: number; width: number; height: number }, side: LogoSide): Promise<{ input: Buffer; left: number; top: number }> {
  const { data, info } = await sharp(mark, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).rotate().resize({ width: spot.width, height: spot.height, fit: "inside" }).png().toBuffer({ resolveWithObject: true });
  const spare = spot.width - info.width;
  return { input: data, top: spot.top, left: spot.left + (side === "left" ? 0 : side === "right" ? spare : Math.round(spare / 2)) };
}

/**
 * Puts a business's logo on a picture, at its one place (LOGO_MARK): the logo's own file, whole,
 * in its own shape, never drawn again. Where that corner is dark, the logo for dark backgrounds
 * is the one put, when there is one. The answer is a PNG of the picture's size.
 */
export async function withLogo(picture: Buffer, logo: { main: Buffer; dark: Buffer | null; side?: LogoSide }): Promise<Buffer> {
  try {
    const read = () => sharp(picture, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" });
    const { width, height } = await read().metadata();
    const side = logo.side ?? "left";
    const spot = logoSpot(width, height, side);
    let mark = logo.main;
    if (logo.dark) {
      const ground = await read().extract(spot).flatten({ background: "#ffffff" }).greyscale().stats();
      if ((ground.channels[0]?.mean ?? 255) < 128) mark = logo.dark;
    }
    return await read().composite([await logoLayer(mark, spot, side)]).png().toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

/**
 * A logo as a square PNG of `size`, whole and centred with room around it. `background`: the
 * colour it sits on (a phone's home screen shows no transparency); null leaves it transparent,
 * for a browser tab.
 */
export async function logoIcon(input: Buffer, size: number, background: string | null): Promise<Buffer> {
  return onCanvas(input, size, size, 0.8, background, "png");
}

/** A logo as the picture shown with a shared link: whole and centred on the store's background, in that picture's shape. */
export async function sharePicture(input: Buffer, width: number, height: number, background: string): Promise<Buffer> {
  return onCanvas(input, width, height, 0.6, background, "jpeg");
}

async function onCanvas(input: Buffer, width: number, height: number, share: number, background: string | null, format: "png" | "jpeg"): Promise<Buffer> {
  try {
    const logo = await sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" })
      .rotate()
      .resize({ width: Math.round(width * share), height: Math.round(height * share), fit: "inside" })
      .png()
      .toBuffer();
    const canvas = sharp({ create: { width, height, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: logo, gravity: "centre" }]);
    return await (format === "png" ? canvas.png({ compressionLevel: 9 }) : canvas.flatten({ background: background ?? "#ffffff" }).jpeg({ quality: 88, mozjpeg: true })).toBuffer();
  } catch (error) {
    throw new UnreadableImage(error);
  }
}

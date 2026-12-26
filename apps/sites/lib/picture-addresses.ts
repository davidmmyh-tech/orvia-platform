import type { PictureFacts, VideoFacts } from "@orvistra/templates";
import type { ShownPicture, ShownVideo } from "@orvistra/templates/view";
import { VIDEO_COPY } from "./public-file-rules";
import { MEDIA_PREFIX } from "./store-routes";

/**
 * Where a store's pictures are asked for (docs/features/sites/pictures.md). A picture with public
 * copies is asked for at a copy's own address, which has its version in it and so never shows
 * anything else: kept for good by a browser and the network in front. One without (a draft in a
 * preview, a store whose copies are not made yet) is asked for by its id, through the API. Pure.
 */
const WIDTH_NAME = /^(\d{1,5})\.webp$/;

const copyAt = (base: string, fileId: string, version: string, name: string): string => `${base}${MEDIA_PREFIX}${fileId}/${version}/${name}`;
const plainAt = (base: string, fileId: string): string => `${base}${MEDIA_PREFIX}${fileId}`;

/** A picture as a page shows it: every width it exists in, for the browser to choose from, and the largest for one that does not choose. */
export function shownPicture(base: string, fileId: string, facts: PictureFacts): ShownPicture {
  const size = { width: facts.width, height: facts.height };
  const version = facts.copies?.version;
  const widths = (facts.copies?.names ?? [])
    .map((name) => ({ name, width: Number(WIDTH_NAME.exec(name)?.[1] ?? 0) }))
    .filter((copy) => copy.width > 0)
    .sort((a, b) => a.width - b.width);
  if (!version || widths.length === 0) return { src: plainAt(base, fileId), ...size };
  return { src: copyAt(base, fileId, version, widths[widths.length - 1]!.name), srcSet: widths.map((copy) => `${copyAt(base, fileId, version, copy.name)} ${String(copy.width)}w`).join(", "), ...size };
}

/** What follows a video's id in the address it is played from through the API: `/media/<id>/video`. Its poster is at the id alone, like a picture. */
export const VIDEO_PART = "video";

/**
 * A video as a page plays it (docs/features/sites/pictures.md, "Videos"): its public copy when
 * the store has one, else through the API by its id; and its poster the same way, as a picture
 * asked for by the video's own id, in every width it exists in.
 */
export function shownVideo(base: string, fileId: string, facts: VideoFacts): ShownVideo {
  const copied = facts.copies?.names.includes(VIDEO_COPY) ? facts.copies.version : null;
  return {
    src: copied ? copyAt(base, fileId, copied, VIDEO_COPY) : `${plainAt(base, fileId)}/${VIDEO_PART}`,
    poster: facts.poster ? shownPicture(base, fileId, { ...facts.poster, copies: facts.copies }) : null,
    width: facts.width,
    height: facts.height,
    ...(facts.sound ? { sound: true } : {}),
  };
}

/** The store's main logo in the shapes a browser, a phone and a shared link ask for. */
export interface LogoPictures {
  /** A browser tab's icons. */
  icons: Array<{ url: string; sizes?: string; type?: string }>;
  /** A phone's home screen. */
  touch: string;
  /** Beside a shared link. */
  share: { url: string; width?: number; height?: number };
  /** The logo itself, for what describes the store to a search engine. */
  mark: string;
}

const ICON = (size: number): string => `icon-${String(size)}.png`;

/** The logo's made shapes when they exist, and the logo itself in every place when they do not. */
export function logoPictures(base: string, fileId: string, facts: PictureFacts): LogoPictures {
  const plain = plainAt(base, fileId);
  const copies = facts.copies;
  const at = (name: string): string | null => (copies?.names.includes(name) ? copyAt(base, fileId, copies.version, name) : null);
  const icons = [32, 192].flatMap((size) => {
    const url = at(ICON(size));
    return url ? [{ url, sizes: `${String(size)}x${String(size)}`, type: "image/png" }] : [];
  });
  const share = at("share.jpg");
  return {
    icons: icons.length > 0 ? icons : [{ url: plain }],
    touch: at(ICON(180)) ?? plain,
    share: share ? { url: share, width: 1200, height: 630 } : { url: plain },
    mark: at(ICON(512)) ?? plain,
  };
}

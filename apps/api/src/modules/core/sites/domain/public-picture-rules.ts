/**
 * The public copies of a store's pictures (docs/features/sites/pictures.md): which pictures get
 * them, in which sizes, and where they are kept. A video the store shows gets copies the same way:
 * the file itself, and its poster in the pictures' widths. Pure: no database, no storage, no clock.
 */

/** The widths a page may ask for. A picture narrower than one gets its own width instead of a larger copy. */
export const PUBLIC_WIDTHS = [320, 640, 1024, 1600] as const;
/** The squares made from a store's main logo: the browser tab's icon, a phone's home screen, an installed site's. */
export const LOGO_ICON_SIZES = [32, 180, 192, 512] as const;
/** The picture shown with a shared link: the logo on the store's background, in the shape shared links are drawn in. */
export const SHARE_PICTURE = { width: 1200, height: 630, name: "share.jpg" } as const;
/** Goes up when the way copies are made changes: every copy is then made again, at a new address. */
export const RECIPE = "v1";
/** Everything under this prefix of the storage is public: the sites app serves it with no check. Nothing private is ever written here. */
export const PUBLIC_PREFIX = "public/";
export const SYNC_PICTURES_QUEUE = "sites.sync-pictures";
export interface SyncPicturesJob {
  storeId: string;
}

/** The widths to make for a picture of this width: the set ones below it, and its own when it is no wider than the largest. */
export function widthsFor(originalWidth: number | null): number[] {
  const largest = PUBLIC_WIDTHS[PUBLIC_WIDTHS.length - 1]!;
  if (!originalWidth || originalWidth <= 0) return [...PUBLIC_WIDTHS];
  const below = PUBLIC_WIDTHS.filter((width) => width < originalWidth);
  return originalWidth <= largest ? [...below, originalWidth] : [...PUBLIC_WIDTHS];
}

/** A video's public copy: the file as it is, never encoded again. Its poster's copies are named like a picture's. */
export const VIDEO_COPY = "video.mp4";
export const widthName = (width: number): string => `${String(width)}.webp`;
export const iconName = (size: number): string => `icon-${String(size)}.png`;

const HEX = /^#[0-9a-f]{6}$/i;
/**
 * A picture's copies are the same whatever the page; the main logo's icons and share picture sit
 * on the store's background colour, so that colour is part of their version (and so of their
 * address): a new colour makes new copies, and nobody is served the old ones under the new look.
 */
export const versionOf = (isMainLogo: boolean, background: string): string => (isMainLogo && HEX.test(background) ? `${RECIPE}-${background.slice(1).toLowerCase()}` : RECIPE);

/** Where a copy is kept. Built from ids and names this file makes, never from a person's text. */
export const publicKey = (storeId: string, fileId: string, version: string, name: string): string => `${PUBLIC_PREFIX}stores/${storeId}/${fileId}/${version}/${name}`;

export interface WantedPicture {
  fileId: string;
  version: string;
  /** The store's main logo: it also gets the icons and the share picture. */
  logo: boolean;
}

/**
 * The copies a store should have now: one set per picture its pages show, and none while it is
 * not public (a draft's pictures are nobody's to see, and a suspended store shows nothing).
 */
export function wantedPictures(store: { public: boolean; shown: readonly string[]; mainLogo: string | null; background: string }): WantedPicture[] {
  if (!store.public) return [];
  return [...new Set(store.shown)].map((fileId) => ({ fileId, logo: fileId === store.mainLogo, version: versionOf(fileId === store.mainLogo, store.background) }));
}

/** What a sync has to do: the pictures with no copies of the wanted version, and the rows nobody wants any more. */
export function planSync<Row extends { fileId: string; version: string }>(wanted: readonly WantedPicture[], rows: readonly Row[]): { make: WantedPicture[]; remove: Row[] } {
  const want = new Map(wanted.map((picture) => [picture.fileId, picture]));
  const have = new Map(rows.map((row) => [row.fileId, row]));
  return { make: wanted.filter((picture) => have.get(picture.fileId)?.version !== picture.version), remove: rows.filter((row) => !want.has(row.fileId)) };
}

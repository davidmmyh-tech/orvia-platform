import { describe, expect, it } from "vitest";
import { isCopyAddress, typeOfCopy } from "./public-file-rules";
import { logoPictures, shownPicture } from "./picture-addresses";

const FILE = "00000000-0000-4000-8000-0000000000a1";
const STORE = "00000000-0000-4000-8000-0000000000c1";
const size = { width: 1200, height: 900 };

describe("where a store's pictures are asked for (docs/features/sites/pictures.md)", () => {
  it("asks for a picture with no copies by its id, through the API", () => {
    expect(shownPicture("", FILE, size)).toEqual({ src: `/media/${FILE}`, ...size });
    expect(shownPicture("/token", FILE, { ...size, copies: null })).toEqual({ src: `/token/media/${FILE}`, ...size });
    // Copies that are no widths (a logo's shapes alone) are no picture to show.
    expect(shownPicture("", FILE, { ...size, copies: { version: "v1", names: ["share.jpg"] } }).srcSet).toBeUndefined();
  });

  it("offers every width a picture exists in, smallest first, and the largest to a browser that does not choose", () => {
    const shown = shownPicture("", FILE, { ...size, copies: { version: "v1", names: ["1200.webp", "320.webp", "640.webp", "icon-32.png"] } });
    expect(shown).toEqual({
      src: `/media/${FILE}/v1/1200.webp`,
      srcSet: `/media/${FILE}/v1/320.webp 320w, /media/${FILE}/v1/640.webp 640w, /media/${FILE}/v1/1200.webp 1200w`,
      ...size,
    });
  });

  it("gives the logo's made shapes to the tab, a phone and a shared link, and the logo itself where none is made", () => {
    const names = ["240.webp", "icon-32.png", "icon-180.png", "icon-192.png", "icon-512.png", "share.jpg"];
    const at = (name: string) => `/media/${FILE}/v1-ffffff/${name}`;
    expect(logoPictures("", FILE, { ...size, copies: { version: "v1-ffffff", names } })).toEqual({
      icons: [
        { url: at("icon-32.png"), sizes: "32x32", type: "image/png" },
        { url: at("icon-192.png"), sizes: "192x192", type: "image/png" },
      ],
      touch: at("icon-180.png"),
      share: { url: at("share.jpg"), width: 1200, height: 630 },
      mark: at("icon-512.png"),
    });
    const plain = `/media/${FILE}`;
    expect(logoPictures("", FILE, size)).toEqual({ icons: [{ url: plain }], touch: plain, share: { url: plain }, mark: plain });
  });

  it("takes only the addresses the worker writes, so none leaves the public folder", () => {
    expect(isCopyAddress(STORE, FILE, "v1", "640.webp")).toBe(true);
    expect(isCopyAddress(STORE, FILE, "v1-0a7f5b", "icon-180.png")).toBe(true);
    expect(isCopyAddress(STORE, FILE, "v1", "share.jpg")).toBe(true);
    for (const [version, name] of [["..", "640.webp"], ["v1", ".."], ["v1", "640.webp/.."], ["v1", "a.svg"], ["v1/..", "640.webp"], ["v1", "share.jpg%00"], ["V1", "640.webp"]] as const) expect(isCopyAddress(STORE, FILE, version, name)).toBe(false);
    expect(isCopyAddress("..", FILE, "v1", "640.webp")).toBe(false);
    expect(isCopyAddress(STORE, "../x", "v1", "640.webp")).toBe(false);
    expect([typeOfCopy("640.webp"), typeOfCopy("icon-32.png"), typeOfCopy("share.jpg")]).toEqual(["image/webp", "image/png", "image/jpeg"]);
  });
});

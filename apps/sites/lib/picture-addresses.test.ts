import { describe, expect, it } from "vitest";
import { isCopyAddress, rangeOf, typeOfCopy } from "./public-file-rules";
import { logoPictures, shownPicture, shownVideo } from "./picture-addresses";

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

  it("plays a video through the API by its id until it has a copy, its poster a picture at the id alone", () => {
    const facts = { width: 720, height: 1280, durationMs: 10_000, poster: { width: 270, height: 480 } };
    expect(shownVideo("", FILE, facts)).toEqual({ src: `/media/${FILE}/video`, poster: { src: `/media/${FILE}`, width: 270, height: 480 }, width: 720, height: 1280 });
    expect(shownVideo("/a-token", FILE, facts).src).toBe(`/a-token/media/${FILE}/video`);
    // One with sound says so, so the page offers to turn it on.
    expect(shownVideo("", FILE, { ...facts, sound: true }).sound).toBe(true);
    expect(shownVideo("", FILE, { ...facts, sound: false })).not.toHaveProperty("sound");
    // Copied: the video and its poster from the public folder, the version in the address.
    expect(shownVideo("", FILE, { ...facts, copies: { version: "v1", names: ["270.webp", "video.mp4"] } })).toEqual({
      src: `/media/${FILE}/v1/video.mp4`,
      poster: { src: `/media/${FILE}/v1/270.webp`, srcSet: `/media/${FILE}/v1/270.webp 270w`, width: 270, height: 480 },
      width: 720,
      height: 1280,
    });
    // A row with the poster's copies and no video's (never written so, but read safely): the video through the API.
    expect(shownVideo("", FILE, { ...facts, copies: { version: "v1", names: ["270.webp"] } }).src).toBe(`/media/${FILE}/video`);
    expect(shownVideo("", FILE, { ...facts, poster: null }).poster).toBeNull();
  });

  it("reads the part of a file a player asks for as the API does", () => {
    expect(rangeOf("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(rangeOf("bytes=500-", 1000)).toEqual({ start: 500, end: 999 });
    expect(rangeOf("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
    expect(rangeOf("bytes=-5000", 1000)).toEqual({ start: 0, end: 999 });
    expect(rangeOf("bytes=900-5000", 1000)).toEqual({ start: 900, end: 999 });
    expect(rangeOf(" bytes=0-0 ", 1000)).toEqual({ start: 0, end: 0 });
    // Not in the file.
    for (const header of ["bytes=1000-", "bytes=1000-1001", "bytes=-0"]) expect(rangeOf(header, 1000), header).toBe("unsatisfiable");
    expect(rangeOf("bytes=-1", 0)).toBe("unsatisfiable");
    // No header, or one that is not understood: the whole file.
    for (const header of [null, undefined, "", "bytes=", "bytes=-", "bytes=5-2", "bytes=0-1,5-9", "items=0-5", "bytes=a-b", "bytes=99999999999999999999-"]) expect(rangeOf(header, 1000), String(header)).toBeNull();
  });

  it("takes only the addresses the worker writes, so none leaves the public folder", () => {
    expect(isCopyAddress(STORE, FILE, "v1", "video.mp4")).toBe(true);
    expect(typeOfCopy("video.mp4")).toBe("video/mp4");
    for (const name of ["video.mov", "video.mp4.webp", "x.mp4", "video.MP4", "../video.mp4"]) expect(isCopyAddress(STORE, FILE, "v1", name), name).toBe(false);
    expect(isCopyAddress(STORE, FILE, "v1", "640.webp")).toBe(true);
    expect(isCopyAddress(STORE, FILE, "v1-0a7f5b", "icon-180.png")).toBe(true);
    expect(isCopyAddress(STORE, FILE, "v1", "share.jpg")).toBe(true);
    for (const [version, name] of [["..", "640.webp"], ["v1", ".."], ["v1", "640.webp/.."], ["v1", "a.svg"], ["v1/..", "640.webp"], ["v1", "share.jpg%00"], ["V1", "640.webp"]] as const) expect(isCopyAddress(STORE, FILE, version, name)).toBe(false);
    expect(isCopyAddress("..", FILE, "v1", "640.webp")).toBe(false);
    expect(isCopyAddress(STORE, "../x", "v1", "640.webp")).toBe(false);
    expect([typeOfCopy("640.webp"), typeOfCopy("icon-32.png"), typeOfCopy("share.jpg")]).toEqual(["image/webp", "image/png", "image/jpeg"]);
  });
});

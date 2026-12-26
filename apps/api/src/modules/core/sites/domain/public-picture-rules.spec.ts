import { iconName, planSync, publicKey, versionOf, VIDEO_COPY, wantedPictures, widthName, widthsFor } from "./public-picture-rules";
import { assertStorageKey } from "@/infra/providers/storage/file-storage.port";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b2";
const STORE = "00000000-0000-4000-8000-0000000000c1";

describe("a store's public picture copies (docs/features/sites/pictures.md)", () => {
  it("makes the set widths below a picture's own, and its own, never a larger copy", () => {
    expect(widthsFor(4000)).toEqual([320, 640, 1024, 1600]);
    expect(widthsFor(1600)).toEqual([320, 640, 1024, 1600]);
    expect(widthsFor(1200)).toEqual([320, 640, 1024, 1200]);
    expect(widthsFor(640)).toEqual([320, 640]);
    expect(widthsFor(200)).toEqual([200]);
    // A size nobody recorded: the set ones, and the encoder does not enlarge.
    expect(widthsFor(null)).toEqual([320, 640, 1024, 1600]);
  });

  it("names and keeps a copy where only ids and its own names decide", () => {
    expect(widthName(640)).toBe("640.webp");
    expect(iconName(180)).toBe("icon-180.png");
    const key = publicKey(STORE, A, versionOf(true, "#0A7F5B"), "share.jpg");
    expect(key).toBe(`public/stores/${STORE}/${A}/v1-0a7f5b/share.jpg`);
    expect(() => assertStorageKey(key)).not.toThrow();
    // A video's copy is the file itself, under the same folder as its poster's widths.
    const video = publicKey(STORE, A, versionOf(false, "#0A7F5B"), VIDEO_COPY);
    expect(video).toBe(`public/stores/${STORE}/${A}/v1/video.mp4`);
    expect(() => assertStorageKey(video)).not.toThrow();
  });

  it("puts the background in the main logo's version only, and never a text that is no colour", () => {
    expect(versionOf(false, "#0A7F5B")).toBe("v1");
    expect(versionOf(true, "#0A7F5B")).toBe("v1-0a7f5b");
    expect(versionOf(true, "red; x")).toBe("v1");
  });

  it("wants copies for what a public store shows, each once, and none for a store that is not public", () => {
    const store = { public: true, shown: [A, B, A], mainLogo: A, background: "#FFFFFF" };
    expect(wantedPictures(store)).toEqual([
      { fileId: A, logo: true, version: "v1-ffffff" },
      { fileId: B, logo: false, version: "v1" },
    ]);
    expect(wantedPictures({ ...store, public: false })).toEqual([]);
  });

  it("makes what is missing or of another version, and removes what nobody shows any more", () => {
    const wanted = wantedPictures({ public: true, shown: [A, B], mainLogo: A, background: "#000000" });
    expect(planSync(wanted, [])).toEqual({ make: wanted, remove: [] });
    // The logo's background changed: made again. B is as wanted. A picture taken off the page goes.
    const gone = { fileId: "00000000-0000-4000-8000-0000000000d4", version: "v1" };
    const plan = planSync(wanted, [{ fileId: A, version: "v1-ffffff" }, { fileId: B, version: "v1" }, gone]);
    expect(plan.make).toEqual([wanted[0]]);
    expect(plan.remove).toEqual([gone]);
    // Unpublished: everything goes.
    expect(planSync([], [{ fileId: B, version: "v1" }])).toEqual({ make: [], remove: [{ fileId: B, version: "v1" }] });
  });
});

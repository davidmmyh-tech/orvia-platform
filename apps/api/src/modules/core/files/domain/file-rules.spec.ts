import { ACCEPTED_TYPES, cleanFileName, downloadName, madeFileName, sniffImageType, storageKeyOf, THUMBNAIL_SIDE, thumbnailSize, workspacePrefix, isMp4, parseRange } from "./file-rules";
import { assertStorageKey } from "@/infra/providers/storage/file-storage.port";

const bytes = (...values: number[]) => Uint8Array.from(values);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0);
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50);

describe("file rules", () => {
  describe("sniffImageType", () => {
    it("reads the type from the first bytes", () => {
      expect(sniffImageType(JPEG)).toBe("image/jpeg");
      expect(sniffImageType(PNG)).toBe("image/png");
      expect(sniffImageType(WEBP)).toBe("image/webp");
    });

    it.each([
      ["an SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
      ["a GIF", Buffer.from("GIF89a......")],
      ["a PDF", Buffer.from("%PDF-1.7 ....")],
      ["HTML", Buffer.from("<!doctype html><html></html>")],
      ["another RIFF file (a WAV)", bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)],
      ["a cut-off PNG signature", bytes(0x89, 0x50, 0x4e, 0x47)],
      ["nothing", bytes()],
    ])("takes %s as no image", (_name, content) => {
      expect(sniffImageType(content)).toBeNull();
    });
  });

  it("logos are PNG or WebP only; photos take JPEG too", () => {
    expect(ACCEPTED_TYPES.logo).toEqual(["image/png", "image/webp"]);
    expect(ACCEPTED_TYPES.photo).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });

  it("builds storage keys from ids only, and the port accepts them", () => {
    const workspaceId = "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d";
    const key = storageKeyOf(workspaceId, "0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f", "image/jpeg");
    expect(key).toBe(`workspaces/${workspaceId}/0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f.jpg`);
    expect(() => assertStorageKey(key)).not.toThrow();
    expect(key.startsWith(workspacePrefix(workspaceId))).toBe(true);
  });

  it("madeFileName names a made file by its title, or by a cut of what was asked for", () => {
    expect(madeFileName("Ramadan table at sunset.")).toBe("Ramadan table at sunset");
    expect(madeFileName(" فانوس\nعلى الترابيزة ")).toBe("فانوس على الترابيزة");
    expect(madeFileName("Picture of the bottle in a warm Ramadan setting with soft golden light, dates and a lantern")).toBe("Picture of the bottle in a warm Ramadan setting with soft");
    // A slash is part of a title, never a path.
    expect(madeFileName("Day/night bottle")).toBe("Day-night bottle");
    expect(madeFileName("ع".repeat(80))).toBe("ع".repeat(60));
    expect([madeFileName(undefined), madeFileName("  "), madeFileName("...")]).toEqual([null, null, null]);
  });

  describe("cleanFileName", () => {
    it("keeps the last path segment and drops what a header or a page could trip on", () => {
      expect(cleanFileName("C:\\Users\\someone\\Pictures\\tote bag.JPG")).toBe("tote bag.JPG");
      expect(cleanFileName("../../etc/passwd")).toBe("passwd");
      expect(cleanFileName('na"me\r\nX-Injected: 1.png')).toBe("nameX-Injected 1.png");
      expect(cleanFileName("حقيبة.png")).toBe("حقيبة.png");
    });

    it("keeps a name's letters in any script, in one composed form, and never cuts a character in two", () => {
      expect(cleanFileName("شعار المتجر الجديد.png")).toBe("شعار المتجر الجديد.png");
      expect(cleanFileName("صورة ١٢ – نهائي (٢).JPG")).toBe("صورة ١٢ – نهائي (٢).JPG");
      // A name typed on a Mac arrives decomposed: "é" as "e" and a combining accent.
      expect(cleanFileName("cafe\u0301.png")).toBe("caf\u00e9.png");
      expect(cleanFileName("أ\u0085ب.png")).toBe("أب.png");
      const long = cleanFileName(`${"ع".repeat(119)}😀😀.png`)!;
      expect(Array.from(long)).toHaveLength(120);
      expect(long.endsWith("😀")).toBe(true);
    });

    it("cuts a long name and gives null when nothing is left", () => {
      expect(cleanFileName(`${"a".repeat(300)}.png`)).toHaveLength(120);
      expect(cleanFileName("")).toBeNull();
      expect(cleanFileName(undefined)).toBeNull();
      expect(cleanFileName("..")).toBeNull();
      expect(cleanFileName('"*?')).toBeNull();
    });
  });

  it("names a download after the original, with the stored type's extension", () => {
    expect(downloadName("tote bag.JPG", "id-1", "image/jpeg")).toBe("tote bag.jpg");
    expect(downloadName("tote bag.JPG", "id-1", "image/webp")).toBe("tote bag.webp");
    expect(downloadName(null, "id-1", "image/png")).toBe("id-1.png");
    expect(downloadName(".png", "id-1", "image/png")).toBe("id-1.png");
    // A name a person typed keeps its dots: only an extension is taken off.
    expect(downloadName("Spring 2.5 offer", "id-1", "image/png")).toBe("Spring 2.5 offer.png");
    expect(downloadName("Summer tote", "id-1", "image/jpeg")).toBe("Summer tote.jpg");
  });

  it("sizes a thumbnail by its longest side, never larger than the picture", () => {
    expect(thumbnailSize(2400, 1600)).toEqual({ width: THUMBNAIL_SIDE, height: 320 });
    expect(thumbnailSize(1600, 2400)).toEqual({ width: 320, height: THUMBNAIL_SIDE });
    expect(thumbnailSize(200, 100)).toEqual({ width: 200, height: 100 });
    expect(thumbnailSize(10_000, 1)).toEqual({ width: THUMBNAIL_SIDE, height: 1 });
  });

  it("names a video's download with mp4, and knows an MP4 by its first box", () => {
    expect(downloadName(null, "id-1", "video/mp4")).toBe("id-1.mp4");
    expect(isMp4(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(12)]))).toBe(true);
    expect(isMp4(Buffer.from("ftyp, but not where a box's type is"))).toBe(false);
    expect(isMp4(Buffer.from([0, 0, 0, 24]))).toBe(false);
  });

  describe("parseRange", () => {
    it("reads one part: from a byte to a byte, to the end, or the last bytes", () => {
      expect(parseRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
      expect(parseRange("bytes=500-", 1000)).toEqual({ start: 500, end: 999 });
      expect(parseRange("bytes=-200", 1000)).toEqual({ start: 800, end: 999 });
      expect(parseRange(" bytes=0-0 ", 1000)).toEqual({ start: 0, end: 0 });
      expect(parseRange("bytes=999-999", 1000)).toEqual({ start: 999, end: 999 });
    });

    it("cuts a part to the file's end", () => {
      expect(parseRange("bytes=900-5000", 1000)).toEqual({ start: 900, end: 999 });
      expect(parseRange("bytes=-5000", 1000)).toEqual({ start: 0, end: 999 });
    });

    it("says a part past the end, or of no byte, cannot be given", () => {
      expect(parseRange("bytes=1000-", 1000)).toBe("unsatisfiable");
      expect(parseRange("bytes=1000-1001", 1000)).toBe("unsatisfiable");
      expect(parseRange("bytes=-0", 1000)).toBe("unsatisfiable");
      expect(parseRange("bytes=0-", 0)).toBe("unsatisfiable");
      expect(parseRange("bytes=-5", 0)).toBe("unsatisfiable");
    });

    it("ignores no header, one it does not understand, and one that asks for several parts", () => {
      expect(parseRange(undefined, 1000)).toBeNull();
      expect(parseRange("", 1000)).toBeNull();
      expect(parseRange("bytes=0-99,200-299", 1000)).toBeNull();
      expect(parseRange("items=0-99", 1000)).toBeNull();
      expect(parseRange("bytes=-", 1000)).toBeNull();
      expect(parseRange("bytes=abc-def", 1000)).toBeNull();
      expect(parseRange("bytes=99-0", 1000)).toBeNull();
      expect(parseRange("bytes=99999999999999999999-", 1000)).toBeNull();
    });
  });
});

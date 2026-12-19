import { ACCEPTED_TYPES, cleanFileName, downloadName, sniffImageType, storageKeyOf, THUMBNAIL_SIDE, thumbnailSize, workspacePrefix } from "./file-rules";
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
});

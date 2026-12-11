import { describe, expect, it } from "vitest";
import { addFiles, formatFileSize, matchesAccept } from "./file-rules";

const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });

describe("file rules", () => {
  it("matches MIME types, wildcards and extensions", () => {
    const png = file("logo.PNG", "image/png");
    expect(matchesAccept(png, ["image/*"])).toBe(true);
    expect(matchesAccept(png, ["image/png"])).toBe(true);
    expect(matchesAccept(png, [".png"])).toBe(true);
    expect(matchesAccept(png, ["application/pdf", ".pdf"])).toBe(false);
    expect(matchesAccept(png, undefined)).toBe(true);
  });

  it("keeps the files that pass and says why the others did not", () => {
    const kept = file("a.pdf", "application/pdf");
    const { files, rejected } = addFiles(
      [kept],
      [
        file("b.png", "image/png"),
        file("c.pdf", "application/pdf", 2000),
        file("d.pdf", "application/pdf"),
        file("e.pdf", "application/pdf"),
      ],
      { accept: [".pdf"], maxSize: 1000, maxFiles: 2 },
    );
    expect(files.map((f) => f.name)).toEqual(["a.pdf", "d.pdf"]);
    expect(rejected.map((r) => [r.file.name, r.reason])).toEqual([
      ["b.png", "wrongType"],
      ["c.pdf", "tooLarge"],
      ["e.pdf", "tooMany"],
    ]);
  });

  it("writes sizes in the reader's language", () => {
    expect(formatFileSize(5 * 1024 * 1024, "en")).toBe("5 MB");
    expect(formatFileSize(1536, "en")).toBe("1.5 kB");
  });
});

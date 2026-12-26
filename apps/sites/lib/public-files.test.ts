import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { servePublicCopy } = await import("./public-files");

const STORE = "00000000-0000-4000-8000-0000000000c1";
const OTHER = "00000000-0000-4000-8000-0000000000c2";
const FILE = "00000000-0000-4000-8000-0000000000a1";

describe("a public copy from the storage's public folder (docs/features/sites/pictures.md)", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "orvistra-public-"));
    await mkdir(join(dir, "stores", STORE, FILE, "v1"), { recursive: true });
    await writeFile(join(dir, "stores", STORE, FILE, "v1", "640.webp"), Buffer.from("test-bytes"));
    await writeFile(join(dir, "stores", STORE, FILE, "v1", "video.mp4"), Buffer.from("0123456789abcdefghij"));
    // What sits beside the public folder's stores is never reached.
    await writeFile(join(dir, "private.txt"), "not for anyone");
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("serves the copy, to be kept for good", async () => {
    const res = await servePublicCopy(dir, STORE, FILE, "v1", "640.webp");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("content-length")).toBe("10");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await res.text()).toBe("test-bytes");
  });

  it("serves a video's copy whole, or the part a player asks for", async () => {
    const whole = await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4");
    expect(whole.status).toBe(200);
    expect(whole.headers.get("content-type")).toBe("video/mp4");
    expect(whole.headers.get("accept-ranges")).toBe("bytes");
    expect(whole.headers.get("content-length")).toBe("20");
    expect(await whole.text()).toBe("0123456789abcdefghij");

    const part = await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "bytes=2-5");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-5/20");
    expect(part.headers.get("content-length")).toBe("4");
    expect(part.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await part.text()).toBe("2345");
    expect(await (await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "bytes=10-")).text()).toBe("abcdefghij");
    expect(await (await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "bytes=-3")).text()).toBe("hij");
    // An end past the file's is cut to it.
    expect((await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "bytes=15-999")).headers.get("content-range")).toBe("bytes 15-19/20");

    // A part that is not in the file; a header that is not understood is answered with the whole file.
    const past = await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "bytes=20-");
    expect(past.status).toBe(416);
    expect(past.headers.get("content-range")).toBe("bytes */20");
    expect(past.headers.get("cache-control")).toBe("no-store");
    expect((await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "bytes=0-1,4-5")).status).toBe(200);
    expect((await servePublicCopy(dir, STORE, FILE, "v1", "video.mp4", "lines=1-2")).status).toBe(200);
  });

  it("answers 404, kept by nobody, for anything else", async () => {
    const asked: Array<[string | null, string | null, string, string, string]> = [
      [dir, STORE, FILE, "v1", "320.webp"], // never made
      [dir, OTHER, FILE, "v1", "640.webp"], // another store's host
      [dir, OTHER, FILE, "v1", "video.mp4"],
      [dir, STORE, FILE, "v1", "video.mov"], // a name the worker never writes
      [dir, null, FILE, "v1", "640.webp"], // a host that is no public store
      [null, STORE, FILE, "v1", "640.webp"], // a server with no public folder
      [dir, STORE, FILE, "..", "640.webp"],
      [dir, STORE, "..", "..", "private.txt"],
      [dir, STORE, FILE, "v1", "../../../../private.txt"],
    ];
    for (const [folder, store, file, version, name] of asked) {
      const res = await servePublicCopy(folder, store, file, version, name);
      expect(res.status, `${version}/${name}`).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });
});

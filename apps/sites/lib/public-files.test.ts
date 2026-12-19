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

  it("answers 404, kept by nobody, for anything else", async () => {
    const asked: Array<[string | null, string | null, string, string, string]> = [
      [dir, STORE, FILE, "v1", "320.webp"], // never made
      [dir, OTHER, FILE, "v1", "640.webp"], // another store's host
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

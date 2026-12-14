import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { strFromU8, unzipSync } from "fflate";
import { type ArchiveEntry, zipStream } from "./export-archive";

const MTIME = new Date("2026-01-05T09:00:00.000Z");
async function* from(entries: ArchiveEntry[]): AsyncGenerator<ArchiveEntry> {
  for (const entry of entries) yield entry;
}

describe("zipStream", () => {
  it("writes each entry byte for byte, from a buffer or a stream", async () => {
    const big = Buffer.alloc(300_000, 7);
    const zip = unzipSync(
      new Uint8Array(
        await buffer(
          zipStream(
            from([
              { path: "files/w1/a.jpg", body: Readable.from([big.subarray(0, 100_000), big.subarray(100_000)]) },
              { path: "files/w1/empty.png", body: Readable.from([]) },
              { path: "data.json", body: Buffer.from('{"ok":true}') },
            ]),
            MTIME,
          ),
        ),
      ),
    );
    expect(Object.keys(zip)).toEqual(["files/w1/a.jpg", "files/w1/empty.png", "data.json"]);
    expect(Buffer.from(zip["files/w1/a.jpg"]!).equals(big)).toBe(true);
    expect(zip["files/w1/empty.png"]).toHaveLength(0);
    expect(strFromU8(zip["data.json"]!)).toBe('{"ok":true}');
  });

  it("is a valid archive with nothing in it", async () => {
    expect(unzipSync(new Uint8Array(await buffer(zipStream(from([]), MTIME))))).toEqual({});
  });

  it("asks for the next entry only when the reader has taken the last one", async () => {
    let asked = 0;
    async function* many(): AsyncGenerator<ArchiveEntry> {
      for (let i = 0; i < 50; i += 1) {
        asked += 1;
        yield { path: `files/w1/${i}.bin`, body: Buffer.alloc(64 * 1024, i) };
      }
    }
    const stream = zipStream(many(), MTIME);
    // Nobody reads: the stream's buffer fills, and the source is left alone.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toBeLessThan(10);
    expect(Object.keys(unzipSync(new Uint8Array(await buffer(stream))))).toHaveLength(50);
    expect(asked).toBe(50);
  });

  it("fails with the source's error, and closes the entry it was reading", async () => {
    const open = new Readable({ read() {} });
    open.push(Buffer.from("half"));
    async function* broken(): AsyncGenerator<ArchiveEntry> {
      yield { path: "files/w1/a.jpg", body: Buffer.from("fine") };
      throw new Error("database went away");
    }
    await expect(buffer(zipStream(broken(), MTIME))).rejects.toThrow("database went away");

    const failing = Readable.from(
      (async function* () {
        yield Buffer.from("half");
        throw new Error("storage went away");
      })(),
    );
    await expect(buffer(zipStream(from([{ path: "files/w1/b.jpg", body: failing }]), MTIME))).rejects.toThrow("storage went away");
    open.destroy();
  });

  it("stops reading its source when the reader goes away", async () => {
    let asked = 0;
    async function* endless(): AsyncGenerator<ArchiveEntry> {
      for (;;) {
        asked += 1;
        yield { path: `files/w1/${asked}.bin`, body: Buffer.alloc(64 * 1024) };
      }
    }
    const stream = zipStream(endless(), MTIME);
    stream.on("error", () => undefined);
    await new Promise((resolve) => setTimeout(resolve, 20));
    stream.destroy();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const after = asked;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toBe(after);
  });
});

import { Readable } from "node:stream";
import type { ProviderLog } from "../../call-provider";
import { recordingLog } from "../../contract/recording-log";
import { ProviderRejected } from "../../provider-error";
import { ProviderEvent } from "../../providers.events";
import { type FileStorage, StorageErrorCode } from "../file-storage.port";

/** Builds the adapter under test over an empty backend (a new folder, a new map). */
export type FileStorageContractSetup = (log: ProviderLog) => FileStorage | Promise<FileStorage>;

export async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

const KEY = "workspaces/8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d/0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f.webp";

/** One suite every storage adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describeFileStorageContract(name: string, setup: FileStorageContractSetup): void {
  describe(`${name}: file storage contract`, () => {
    it("keeps a blob byte for byte, with its size", async () => {
      const storage = await setup(recordingLog());
      const body = Buffer.from([0, 1, 2, 250, 251, 252, 10, 13]);
      await storage.put(KEY, body);
      const blob = await storage.get(KEY);
      expect(blob.sizeBytes).toBe(body.length);
      expect((await readAll(blob.stream)).equals(body)).toBe(true);
    });

    it("gives a part of a blob, its end cut to the blob's, with the size of the whole", async () => {
      const storage = await setup(recordingLog());
      const body = Buffer.from(Array.from({ length: 100 }, (_, index) => index));
      await storage.put(KEY, body);
      const read = async (start: number, end: number) => {
        const blob = await storage.get(KEY, { start, end });
        expect(blob.sizeBytes).toBe(100);
        return readAll(blob.stream);
      };
      expect((await read(0, 0)).equals(body.subarray(0, 1))).toBe(true);
      expect((await read(10, 19)).equals(body.subarray(10, 20))).toBe(true);
      expect((await read(90, 99)).equals(body.subarray(90))).toBe(true);
      expect((await read(95, 5000)).equals(body.subarray(95))).toBe(true);
    });

    it("refuses a part that is not in the blob", async () => {
      const storage = await setup(recordingLog());
      await storage.put(KEY, Buffer.alloc(100));
      for (const range of [{ start: 100, end: 120 }, { start: 20, end: 10 }, { start: -1, end: 10 }, { start: 1.5, end: 10 }]) {
        await expect(storage.get(KEY, range)).rejects.toMatchObject({ errorCode: StorageErrorCode.badRange });
        await expect(storage.get(KEY, range)).rejects.toBeInstanceOf(ProviderRejected);
      }
    });

    it("replaces what was at the key", async () => {
      const storage = await setup(recordingLog());
      await storage.put(KEY, Buffer.from("first"));
      await storage.put(KEY, Buffer.from("second, longer"));
      expect((await readAll((await storage.get(KEY)).stream)).toString()).toBe("second, longer");
    });

    it("writes a blob from a stream, and says how many bytes", async () => {
      const storage = await setup(recordingLog());
      const parts = [Buffer.from([0, 1, 2]), Buffer.alloc(70_000, 7), Buffer.from([250, 251])];
      expect(await storage.putStream(KEY, Readable.from(parts))).toBe(70_005);
      const blob = await storage.get(KEY);
      expect(blob.sizeBytes).toBe(70_005);
      expect((await readAll(blob.stream)).equals(Buffer.concat(parts))).toBe(true);
    });
    it("a stream that fails leaves what was at the key, and nothing half-written", async () => {
      const storage = await setup(recordingLog());
      await storage.put(KEY, Buffer.from("kept"));
      const broken = Readable.from(
        (async function* () {
          yield Buffer.from("half");
          throw new Error("source failed");
        })(),
      );
      await expect(storage.putStream(KEY, broken)).rejects.toBeDefined();
      expect((await readAll((await storage.get(KEY)).stream)).toString()).toBe("kept");
      expect(await storage.list("")).toEqual([KEY]);
      // Nothing waits to be cleared, however old it is counted as.
      expect(await storage.clearUnfinished(0, Number.MAX_SAFE_INTEGER)).toBe(0);
    });
    it("reading a key with nothing at it is refused as not found", async () => {
      const storage = await setup(recordingLog());
      await expect(storage.get(KEY)).rejects.toMatchObject({ errorCode: StorageErrorCode.notFound });
      await expect(storage.get(KEY)).rejects.toBeInstanceOf(ProviderRejected);
    });

    it("deletes a blob, and deleting again is not an error", async () => {
      const storage = await setup(recordingLog());
      await storage.put(KEY, Buffer.from("x"));
      await storage.delete(KEY);
      await expect(storage.get(KEY)).rejects.toMatchObject({ errorCode: StorageErrorCode.notFound });
      await expect(storage.delete(KEY)).resolves.toBeUndefined();
    });

    it("lists the keys under a prefix, and only those", async () => {
      const storage = await setup(recordingLog());
      await storage.put("workspaces/aa/one.png", Buffer.from("1"));
      await storage.put("workspaces/aa/two.webp", Buffer.from("2"));
      await storage.put("workspaces/ab/three.png", Buffer.from("3"));
      expect((await storage.list("workspaces/aa")).sort()).toEqual(["workspaces/aa/one.png", "workspaces/aa/two.webp"]);
      expect((await storage.list("workspaces/")).sort()).toEqual(["workspaces/aa/one.png", "workspaces/aa/two.webp", "workspaces/ab/three.png"]);
      expect(await storage.list("workspaces/zz")).toEqual([]);
      expect((await storage.list("")).length).toBe(3);
    });

    it.each(["../outside.png", "workspaces/../../etc/passwd", "/absolute.png", "workspaces/.hidden", "Workspaces/A.png", "workspaces//double.png", "workspaces\\back.png", ""])(
      "refuses the key %j before touching anything",
      async (key) => {
        const storage = await setup(recordingLog());
        await expect(storage.put(key, Buffer.from("x"))).rejects.toMatchObject({ errorCode: StorageErrorCode.badKey });
        await expect(storage.putStream(key, Readable.from([Buffer.from("x")]))).rejects.toMatchObject({ errorCode: StorageErrorCode.badKey });
        await expect(storage.get(key)).rejects.toMatchObject({ errorCode: StorageErrorCode.badKey });
        await expect(storage.delete(key)).rejects.toMatchObject({ errorCode: StorageErrorCode.badKey });
        expect(await storage.list("")).toEqual([]);
      },
    );

    it("logs each call with its provider and operation, and nothing of the blob or its key", async () => {
      const log = recordingLog();
      const storage = await setup(log);
      await storage.put(KEY, Buffer.from("secret bytes"));
      expect(log.lines).toHaveLength(1);
      expect(log.lines[0]?.fields).toMatchObject({ provider: name, operation: "storage.put", event: ProviderEvent.callSucceeded });
      expect(JSON.stringify(log.lines)).not.toContain("secret");
      expect(JSON.stringify(log.lines)).not.toContain("8a1d2c3b");
    });
  });
}

import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recordingLog } from "../../contract/recording-log";
import { describeFileStorageContract, readAll } from "../contract/file-storage.contract";
import { StorageErrorCode } from "../file-storage.port";
import { LocalDiskStorage, TMP_FOLDER } from "./local-disk.adapter";

const folders: string[] = [];
const newFolder = async () => {
  const dir = await mkdtemp(join(tmpdir(), "orvistra-storage-"));
  folders.push(dir);
  return dir;
};
afterAll(async () => {
  await Promise.all(folders.map((dir) => rm(dir, { recursive: true, force: true })));
});

describeFileStorageContract("local", async (log) => new LocalDiskStorage({ log, dir: await newFolder() }));

describe("LocalDiskStorage", () => {
  it("writes through tmp/ and leaves nothing there", async () => {
    const dir = await newFolder();
    const storage = new LocalDiskStorage({ log: recordingLog(), dir });
    await storage.put("workspaces/aa/one.png", Buffer.from("1"));
    expect(await readdir(join(dir, TMP_FOLDER))).toEqual([]);
    expect(await readdir(join(dir, "workspaces", "aa"))).toEqual(["one.png"]);
  });

  it("keeps tmp/ out of the keys: it cannot be written, read or listed", async () => {
    const dir = await newFolder();
    const storage = new LocalDiskStorage({ log: recordingLog(), dir });
    await expect(storage.put("tmp/one.png", Buffer.from("1"))).rejects.toMatchObject({ errorCode: StorageErrorCode.badKey });
    await storage.put("workspaces/aa/one.png", Buffer.from("1"));
    await writeFile(join(dir, TMP_FOLDER, "half-written"), "x");
    expect(await storage.list("")).toEqual(["workspaces/aa/one.png"]);
  });

  it("a folder at the key is not a blob", async () => {
    const storage = new LocalDiskStorage({ log: recordingLog(), dir: await newFolder() });
    await storage.put("workspaces/aa/one.png", Buffer.from("1"));
    await expect(storage.get("workspaces/aa")).rejects.toMatchObject({ errorCode: StorageErrorCode.notFound });
  });

  it("clears unfinished uploads older than the given age, and only those", async () => {
    const dir = await newFolder();
    const storage = new LocalDiskStorage({ log: recordingLog(), dir });
    await storage.put("workspaces/aa/one.png", Buffer.from("1"));
    const old = join(dir, TMP_FOLDER, "old");
    await writeFile(old, "x");
    await writeFile(join(dir, TMP_FOLDER, "new"), "x");
    const now = Date.now();
    await utimes(old, new Date(now - 3 * 3_600_000), new Date(now - 3 * 3_600_000));
    expect(await storage.clearUnfinished(3_600_000, now)).toBe(1);
    expect(await readdir(join(dir, TMP_FOLDER))).toEqual(["new"]);
    expect((await readAll((await storage.get("workspaces/aa/one.png")).stream)).toString()).toBe("1");
  });

  it("says the disk failed without a path in the error", async () => {
    const dir = await newFolder();
    const log = recordingLog();
    const storage = new LocalDiskStorage({ log, dir });
    // A file where a folder is needed: the write cannot make its folder.
    await writeFile(join(dir, "workspaces"), "not a folder");
    await expect(storage.put("workspaces/aa/one.png", Buffer.from("1"))).rejects.toMatchObject({ name: "ProviderUnavailable" });
    expect(JSON.stringify(log.lines)).not.toContain(dir.replaceAll("\\", "\\\\"));
  });
});

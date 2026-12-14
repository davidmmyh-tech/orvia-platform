import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { assertStorageKey, assertStoragePrefix, type FileStorage, StorageErrorCode, StorageOperation, type StoredBlob } from "../file-storage.port";

/** Uploads in progress: written here first, then renamed into place. Cleared of old files daily. */
export const TMP_FOLDER = "tmp";

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
/** A large blob may take minutes to write; still one try. */
const ONCE_SLOW = { attempts: 1, timeoutMs: 30 * 60_000 };
/** One try: a disk that fails now fails again at once, and a rename is not worth repeating blindly. */
const ONCE = { attempts: 1, timeoutMs: 30_000 };

/**
 * Files in a folder on this server (a volume on the VPS, in the nightly backup). With several
 * copies of the API, every copy and the worker mount the same folder.
 */
export class LocalDiskStorage implements FileStorage {
  readonly name = "local";
  private readonly root: string;

  constructor(private readonly options: { log: ProviderLog; dir: string }) {
    this.root = resolve(options.dir);
  }

  put(key: string, body: Buffer): Promise<void> {
    return this.call(StorageOperation.put, async () => {
      const target = this.pathOf(key);
      const tmp = join(this.root, TMP_FOLDER, randomUUID());
      await mkdir(dirname(tmp), { recursive: true });
      await mkdir(dirname(target), { recursive: true });
      try {
        await writeFile(tmp, body);
        // A rename inside one volume is atomic: the key holds the old blob or the whole new one.
        await rename(tmp, target);
      } catch (error) {
        await rm(tmp, { force: true }).catch(() => undefined);
        throw error;
      }
    });
  }

  putStream(key: string, body: Readable): Promise<number> {
    return this.call(
      StorageOperation.put,
      async () => {
        const target = this.pathOf(key);
        const tmp = join(this.root, TMP_FOLDER, randomUUID());
        await mkdir(dirname(tmp), { recursive: true });
        await mkdir(dirname(target), { recursive: true });
        try {
          await pipeline(body, createWriteStream(tmp));
          const { size } = await stat(tmp);
          await rename(tmp, target);
          return size;
        } catch (error) {
          body.destroy();
          await rm(tmp, { force: true }).catch(() => undefined);
          throw error;
        }
      },
      ONCE_SLOW,
    );
  }
  get(key: string): Promise<StoredBlob> {
    return this.call(StorageOperation.get, async () => {
      const path = this.pathOf(key);
      const info = await stat(path).catch((error: unknown) => {
        if (isMissing(error)) throw new ProviderRejected(StorageErrorCode.notFound);
        throw error;
      });
      if (!info.isFile()) throw new ProviderRejected(StorageErrorCode.notFound);
      return { stream: createReadStream(path), sizeBytes: info.size };
    });
  }

  delete(key: string): Promise<void> {
    return this.call(StorageOperation.delete, () => rm(this.pathOf(key), { force: true }));
  }

  list(prefix: string): Promise<string[]> {
    return this.call(StorageOperation.list, async () => {
      assertStoragePrefix(prefix);
      const start = join(this.root, ...prefix.split("/").filter(Boolean));
      const entries = await readdir(start, { recursive: true, withFileTypes: true }).catch((error: unknown) => {
        if (isMissing(error)) return [];
        throw error;
      });
      return entries
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(this.root.length + 1).split(sep).join("/"))
        .filter((key) => !key.startsWith(`${TMP_FOLDER}/`));
    });
  }

  /** A folder has no links of its own: the API serves the blob. */
  signedUrl(): Promise<string | null> {
    return Promise.resolve(null);
  }

  /** Removes uploads in progress older than `olderThanMs` (a write that never finished). Returns how many. */
  async clearUnfinished(olderThanMs: number, now: number): Promise<number> {
    const folder = join(this.root, TMP_FOLDER);
    const names = await readdir(folder).catch(() => [] as string[]);
    let removed = 0;
    for (const name of names) {
      const path = join(folder, name);
      const info = await stat(path).catch(() => null);
      if (!info || now - info.mtimeMs < olderThanMs) continue;
      await rm(path, { force: true });
      removed += 1;
    }
    return removed;
  }

  private pathOf(key: string): string {
    assertStorageKey(key);
    if (key === TMP_FOLDER || key.startsWith(`${TMP_FOLDER}/`)) throw new ProviderRejected(StorageErrorCode.badKey);
    const path = resolve(this.root, ...key.split("/"));
    // Belt and braces: the key rules already keep it inside the root.
    if (!path.startsWith(this.root + sep)) throw new ProviderRejected(StorageErrorCode.badKey);
    return path;
  }

  private call<T>(operation: string, run: () => Promise<T>, policy = ONCE): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy }, async () => {
      try {
        return await run();
      } catch (error) {
        if (error instanceof ProviderRejected || error instanceof ProviderUnavailable) throw error;
        // The disk's own error (full, read-only, permissions): its code goes to the log, never a path.
        throw new ProviderUnavailable(`storage_${String((error as NodeJS.ErrnoException).code ?? "error").toLowerCase()}`, { cause: error, retryable: false });
      }
    });
  }
}

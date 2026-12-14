import { Readable } from "node:stream";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderRejected } from "../../provider-error";
import { simulatedWait } from "../../simulations";
import { assertStorageKey, assertStoragePrefix, type FileStorage, StorageErrorCode, StorageOperation, type StoredBlob } from "../file-storage.port";

/**
 * Pretend storage for tests: blobs in this process's memory, gone when it ends. Tests read
 * `blobs`, or set `failWith` to make the next calls fail. One process only: the worker and the
 * API do not share it, so anything run as two programs uses `local`.
 */
export class SimulatedStorage implements FileStorage {
  readonly name = "simulated";
  readonly blobs = new Map<string, Buffer>();
  failWith: Error | null = null;

  constructor(private readonly options: { log: ProviderLog; callDelayMs?: number }) {}

  put(key: string, body: Buffer): Promise<void> {
    return this.call(StorageOperation.put, () => {
      assertStorageKey(key);
      this.blobs.set(key, Buffer.from(body));
    });
  }

  get(key: string): Promise<StoredBlob> {
    return this.call(StorageOperation.get, () => {
      assertStorageKey(key);
      const blob = this.blobs.get(key);
      if (!blob) throw new ProviderRejected(StorageErrorCode.notFound);
      return { stream: Readable.from([blob]), sizeBytes: blob.length };
    });
  }

  delete(key: string): Promise<void> {
    return this.call(StorageOperation.delete, () => {
      assertStorageKey(key);
      this.blobs.delete(key);
    });
  }

  list(prefix: string): Promise<string[]> {
    return this.call(StorageOperation.list, () => {
      assertStoragePrefix(prefix);
      const under = prefix === "" || prefix.endsWith("/") ? prefix : `${prefix}/`;
      return [...this.blobs.keys()].filter((key) => key.startsWith(under));
    });
  }

  signedUrl(): Promise<string | null> {
    return Promise.resolve(null);
  }

  private call<T>(operation: string, run: () => T): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      if (this.failWith) throw this.failWith;
      return run();
    });
  }
}

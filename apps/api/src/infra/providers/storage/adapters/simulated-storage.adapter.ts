import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderRejected } from "../../provider-error";
import { simulatedWait } from "../../simulations";
import { assertStorageKey, assertStoragePrefix, type BlobRange, type FileStorage, rangeWithin, StorageErrorCode, StorageOperation, type StoredBlob } from "../file-storage.port";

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

  putStream(key: string, body: Readable): Promise<number> {
    return callProvider({ provider: this.name, operation: StorageOperation.put, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      assertStorageKey(key);
      if (this.failWith) {
        body.destroy();
        throw this.failWith;
      }
      // Read whole before it is kept: a stream that fails leaves nothing at the key.
      const whole = await buffer(body);
      this.blobs.set(key, whole);
      return whole.length;
    });
  }
  get(key: string, range?: BlobRange): Promise<StoredBlob> {
    return this.call(StorageOperation.get, () => {
      assertStorageKey(key);
      const blob = this.blobs.get(key);
      if (!blob) throw new ProviderRejected(StorageErrorCode.notFound);
      const part = range ? rangeWithin(range, blob.length) : null;
      return { stream: Readable.from([part ? blob.subarray(part.start, part.end + 1) : blob]), sizeBytes: blob.length };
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

  /** Memory holds no half-written blobs. */
  clearUnfinished(): Promise<number> {
    return Promise.resolve(0);
  }

  private call<T>(operation: string, run: () => T): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      if (this.failWith) throw this.failWith;
      return run();
    });
  }
}

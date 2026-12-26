/**
 * The file storage capability (docs/features/files-and-storage.md): one port, adapters chosen by
 * config (`STORAGE_PROVIDER`). Keys are relative paths built from ids, never from a person's file
 * name.
 */
import type { Readable } from "node:stream";
import { ProviderRejected } from "../provider-error";

/**
 * Where files are kept (docs/features/files-and-storage.md, Storage). One port, adapters chosen by
 * config (`STORAGE_PROVIDER`). Modules inject FILE_STORAGE and never import an adapter. Blobs are
 * private: a browser gets one only through the API's access check. The port gives no link to a
 * blob, signed or not, on purpose (files-and-storage.md, Private).
 */
export const FILE_STORAGE = Symbol("FILE_STORAGE");

/** `local`: a folder on this server (STORAGE_LOCAL_DIR). `simulated`: in memory, for tests. */
export const STORAGE_ADAPTER_NAMES = ["local", "simulated"] as const;
export type StorageAdapterName = (typeof STORAGE_ADAPTER_NAMES)[number];

export const StorageOperation = { put: "storage.put", get: "storage.get", delete: "storage.delete", list: "storage.list" } as const;

export const StorageErrorCode = {
  /** No blob at the key. */
  notFound: "storage_not_found",
  /** The key is not one this port accepts. */
  badKey: "storage_bad_key",
  /** The part asked for is not in the blob: it starts past its end, or ends before it starts. */
  badRange: "storage_bad_range",
} as const;

/** A blob to read. `stream` must be read or destroyed. */
export interface StoredBlob {
  /** The blob's bytes, or only the part that was asked for. */
  stream: Readable;
  /** The size of the whole blob, also when a part was asked for. */
  sizeBytes: number;
}

/** A part of a blob, by its first and last byte, both counted from 0 and both included. */
export interface BlobRange {
  start: number;
  end: number;
}

export interface FileStorage {
  readonly name: StorageAdapterName;
  /**
   * Writes the whole blob at `key`, replacing what was there. All or nothing: a reader never sees
   * half a file, and a failed write leaves nothing at the key. Throws ProviderUnavailable.
   */
  put(key: string, body: Buffer): Promise<void>;
  /**
   * The same as `put`, from a stream: for a blob too large to hold in memory (an account's export).
   * All or nothing too: a stream that fails leaves nothing at the key. Returns the bytes written.
   */
  putStream(key: string, body: Readable): Promise<number>;
  /**
   * The blob, or with `range` only that part of it (a player seeking in a video). An end past the
   * blob's is cut to it. Throws ProviderRejected: `storage_not_found` when nothing is at the key,
   * `storage_bad_range` for a part that is not in the blob. ProviderUnavailable otherwise.
   */
  get(key: string, range?: BlobRange): Promise<StoredBlob>;
  /** Removes the blob. A key with nothing at it is not an error: deleting twice is safe. */
  delete(key: string): Promise<void>;
  /** Every key under `prefix`, in no order, for the check that finds blobs with no row. */
  list(prefix: string): Promise<string[]>;
  /**
   * Removes writes that never finished and are older than `olderThanMs` at `now` (epoch ms).
   * Returns how many. A storage that keeps no half-written blobs returns 0.
   */
  clearUnfinished(olderThanMs: number, now: number): Promise<number>;
}

const KEY = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/;

/**
 * Keys are relative paths we build from ids (`workspaces/<id>/<id>.webp`): lowercase letters,
 * digits, dot, dash and underscore, in segments that never start with a dot. Anything else is
 * refused before it reaches a disk or a URL, so a key can never leave the storage root.
 */
export function assertStorageKey(key: string): void {
  if (key.length > 300 || !KEY.test(key) || key.includes("..")) throw new ProviderRejected(StorageErrorCode.badKey);
}

/** The part to read of a blob of `sizeBytes`, its end cut to the blob's. Throws `storage_bad_range`. */
export function rangeWithin(range: BlobRange, sizeBytes: number): BlobRange {
  const { start, end } = range;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= sizeBytes) throw new ProviderRejected(StorageErrorCode.badRange);
  return { start, end: Math.min(end, sizeBytes - 1) };
}

/** A prefix is a key, or a key with a trailing slash, or empty (everything). */
export function assertStoragePrefix(prefix: string): void {
  if (prefix === "") return;
  assertStorageKey(prefix.endsWith("/") ? prefix.slice(0, -1) : prefix);
}

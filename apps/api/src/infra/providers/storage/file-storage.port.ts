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
 * private: a browser gets one through the API's access check, or through a short signed link.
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
} as const;

/** A blob to read. `stream` must be read or destroyed. */
export interface StoredBlob {
  stream: Readable;
  sizeBytes: number;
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
  /** Throws ProviderRejected (`storage_not_found`) when nothing is at the key, ProviderUnavailable otherwise. */
  get(key: string): Promise<StoredBlob>;
  /** Removes the blob. A key with nothing at it is not an error: deleting twice is safe. */
  delete(key: string): Promise<void>;
  /** Every key under `prefix`, in no order, for the check that finds blobs with no row. */
  list(prefix: string): Promise<string[]>;
  /**
   * A link the browser can fetch the blob from directly until it expires, or null when this
   * storage has none: the API then serves the blob itself.
   */
  signedUrl(key: string, expiresInSeconds: number): Promise<string | null>;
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

/** A prefix is a key, or a key with a trailing slash, or empty (everything). */
export function assertStoragePrefix(prefix: string): void {
  if (prefix === "") return;
  assertStorageKey(prefix.endsWith("/") ? prefix.slice(0, -1) : prefix);
}

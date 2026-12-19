import "server-only";
import { Redis } from "ioredis";
import { settings } from "./settings";
import type { LookupCache } from "./store-lookup";

const COMMAND_TIMEOUT_MS = 500;

let client: Redis | null | undefined;

/**
 * The cache instance (CLAUDE.md: it may lose any key), or null when none is set. It never holds a
 * request for long: a command that has no answer in half a second fails (the first ones wait that
 * long for the connection to open), and the caller goes on without.
 */
function redis(): Redis | null {
  if (client !== undefined) return client;
  const url = settings().cacheRedisUrl;
  if (!url) return (client = null);
  client = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 2000, commandTimeout: COMMAND_TIMEOUT_MS });
  // Without a listener an unreachable instance would crash the process; the callers handle each failed command.
  client.on("error", () => undefined);
  return client;
}

export function lookupCache(): LookupCache | null {
  const instance = redis();
  if (!instance) return null;
  return {
    get: (key) => instance.get(key),
    set: async (key, value, seconds) => {
      await instance.set(key, value, "EX", seconds);
    },
    del: async (keys) => {
      await instance.del(...keys);
    },
  };
}

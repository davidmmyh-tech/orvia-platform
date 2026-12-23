/**
 * The sites app's settings, read from the environment and checked once (docs/features/sites/request-path.md).
 * Pure: the caller passes the environment. `apps/sites/.env.example` and
 * `deploy/env/sites.env.example` list every one.
 */
export interface Settings {
  /** The domain every store's host ends with, without a port: `<slug>.<storesDomain>`. Never written in code. */
  storesDomain: string;
  /** Where the API answers on the internal network. Never the public API host, which refuses /v1/storefront. */
  apiUrl: string;
  /** Sent with every call to /v1/storefront/*: the same value as the API's STOREFRONT_INTERNAL_KEY. */
  internalKey: string;
  /** The cache instance, where each host's store is remembered. Null: every lookup asks the API. */
  cacheRedisUrl: string | null;
  /** Proxies in front of this app that write `X-Forwarded-For`: 0 locally, 1 on the server. */
  trustedProxies: number;
  /**
   * The origins of the dashboards whose editor may show a preview in a frame and send it settings
   * to draw (docs/features/sites/editor.md). None: a preview is shown in no frame and listens to nobody.
   */
  editorOrigins: string[];
  /**
   * Whether search engines may list the stores served here (docs/features/sites/seo.md). Off
   * unless set to true: a staging server's test stores are never listed, and every page and
   * robots.txt then says so.
   */
  indexable: boolean;
  /**
   * The storage's public folder as this app sees it (docs/features/sites/pictures.md): the public
   * copies of stores' pictures are read from it. Null: this server has none, and every picture is
   * asked for through the API.
   */
  publicFilesDir: string | null;
  /**
   * The API's public origin, where a shopper's browser opens its chat's live connection
   * (`/v1/realtime`, docs/features/realtime.md). Null: the chat asks for new lines every 3 seconds.
   */
  realtimeUrl: string | null;
}

export const INTERNAL_KEY_MIN_LENGTH = 32;

const HOSTNAME = /^(?=.{1,253}$)[a-z0-9-]+(?:\.[a-z0-9-]+)*$/;

function isUrl(value: string, protocols: string[]): boolean {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Exactly a scheme and a host, as a browser writes an origin. */
function isOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && url.origin === value;
  } catch {
    return false;
  }
}

/** The settings, or every reason they are not usable. An empty value means unset. */
export function readSettings(env: Record<string, string | undefined>): { settings: Settings } | { problems: string[] } {
  const value = (name: string): string => (env[name] ?? "").trim();
  const problems: string[] = [];

  const storesDomain = value("STORES_DOMAIN").toLowerCase();
  if (!HOSTNAME.test(storesDomain)) problems.push("STORES_DOMAIN must be a domain name without a scheme or a port, for example localhost");
  const apiUrl = value("API_INTERNAL_URL").replace(/\/+$/, "");
  if (!isUrl(apiUrl, ["http:", "https:"])) problems.push("API_INTERNAL_URL must be the API's address on the internal network, for example http://localhost:4000");
  const internalKey = value("STOREFRONT_INTERNAL_KEY");
  if (internalKey.length < INTERNAL_KEY_MIN_LENGTH) problems.push(`STOREFRONT_INTERNAL_KEY must be at least ${String(INTERNAL_KEY_MIN_LENGTH)} characters, the same value as the API's`);
  const cacheRedisUrl = value("CACHE_REDIS_URL");
  if (cacheRedisUrl && !isUrl(cacheRedisUrl, ["redis:", "rediss:"])) problems.push("CACHE_REDIS_URL must be a redis:// address, or empty");
  const hops = value("TRUST_PROXY") || "0";
  if (!/^\d+$/.test(hops)) problems.push("TRUST_PROXY must be a whole number: 0 locally, 1 on the server");

  const editorOrigins = value("EDITOR_ORIGINS").split(",").map((origin) => origin.trim()).filter(Boolean);
  if (!editorOrigins.every(isOrigin)) problems.push("EDITOR_ORIGINS must be the dashboard's origins, separated by commas, each a scheme and a host with no path, for example http://localhost:5173");

  const listed = value("STORES_INDEXABLE") || "false";
  if (listed !== "true" && listed !== "false") problems.push("STORES_INDEXABLE must be true or false: true only where real stores are served");

  const publicFilesDir = value("PUBLIC_FILES_DIR");
  const realtimeUrl = value("REALTIME_URL");
  if (realtimeUrl && !isOrigin(realtimeUrl)) problems.push("REALTIME_URL must be the API's public origin, a scheme and a host with no path, for example http://localhost:4000");

  if (problems.length) return { problems };
  return { settings: { storesDomain, apiUrl, internalKey, cacheRedisUrl: cacheRedisUrl || null, trustedProxies: Number(hops), editorOrigins, indexable: listed === "true", publicFilesDir: publicFilesDir || null, realtimeUrl: realtimeUrl || null } };
}

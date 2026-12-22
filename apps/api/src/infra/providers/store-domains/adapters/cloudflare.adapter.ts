import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, type ProviderError, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import type { DnsRecords } from "../dns-records";
import { type HostnameState, StoreDomainErrorCode, StoreDomainOperation, type StoreDomainProvider } from "../store-domains.port";

export const CLOUDFLARE_API_URL = "https://api.cloudflare.com/client/v4";

export interface CloudflareOptions {
  /** An API token that may edit "SSL and Certificates" in the zone, and nothing else. */
  apiToken: string;
  zoneId: string;
  /** A proxied hostname in the zone that leads to our servers: what merchants point their CNAME at. */
  target: string;
  log: ProviderLog;
  dns: DnsRecords;
  /** Tests pass a fake; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  policy?: Partial<RetryPolicy>;
}

/** Only what we read (https://developers.cloudflare.com/api/resources/custom_hostnames/methods/get/). */
interface CustomHostname {
  id?: unknown;
  hostname?: unknown;
  status?: unknown;
  ssl?: { status?: unknown } | null;
}
interface Answer {
  success?: unknown;
  errors?: Array<{ code?: unknown }>;
  result?: unknown;
}

/** Hostname statuses that route visitors to us. Every other one (pending, moved, blocked, deleted…) does not. */
const ROUTED = new Set(["active", "active_redeploying"]);
/** Certificate statuses with a certificate in use: a renewal keeps the one before until the next is ready. */
const SECURED = new Set(["active", "staging_active", "backup_issued", "pending_expiration"]);

/**
 * Cloudflare for SaaS over its HTTP API
 * (https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/). The only file
 * that talks to it. A hostname is found by its name each time, so no id of theirs is ever stored.
 * Certificates are validated over HTTP, which needs nothing more from the merchant than the CNAME.
 */
export class CloudflareStoreDomains implements StoreDomainProvider {
  readonly name = "cloudflare";
  readonly simulated = false;
  readonly target: string;
  private readonly fetch: typeof fetch;

  constructor(private readonly options: CloudflareOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.target = options.target;
  }

  hasProof(name: string, value: string): Promise<boolean> {
    return this.run(StoreDomainOperation.proof, async () => (await this.options.dns.txt(name)).some((text) => text.trim() === value));
  }

  pointsHere(hostname: string): Promise<boolean> {
    return this.run(StoreDomainOperation.pointing, async () => (await this.options.dns.cname(hostname)).includes(this.target));
  }

  connect(hostname: string): Promise<HostnameState> {
    return this.run(StoreDomainOperation.connect, async (signal) => {
      // Looked for first: a repeat of a call that landed finds what it made.
      const known = await this.find(hostname, signal);
      if (known) {
        const now = stateOf(known);
        if (now === "live") return now;
        // Made before the merchant's record pointed here: Cloudflare finishes its checks only when
        // asked again (https://developers.cloudflare.com/api/resources/custom_hostnames/methods/create/,
        // "the PATCH method must be used once it is"). Asked at each look until it is live.
        const again = await this.call("PATCH", `/${encodeURIComponent(String(known.id))}`, signal, { ssl: { method: "http", type: "dv" } });
        return stateOf(again as CustomHostname);
      }
      const made = await this.call("POST", "", signal, { hostname, ssl: { method: "http", type: "dv" } });
      return stateOf(made as CustomHostname);
    });
  }

  state(hostname: string): Promise<HostnameState | null> {
    return this.run(StoreDomainOperation.state, async (signal) => {
      const known = await this.find(hostname, signal);
      return known && stateOf(known);
    });
  }

  remove(hostname: string): Promise<void> {
    return this.run(StoreDomainOperation.remove, async (signal) => {
      const known = await this.find(hostname, signal);
      if (known) await this.call("DELETE", `/${encodeURIComponent(String(known.id))}`, signal);
    });
  }

  private async find(hostname: string, signal: AbortSignal): Promise<CustomHostname | null> {
    const list = await this.call("GET", `?hostname=${encodeURIComponent(hostname)}`, signal);
    if (!Array.isArray(list)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
    // The exact name, whatever the filter matched: another merchant's hostname is never touched.
    return (list as CustomHostname[]).find((one) => one.hostname === hostname && typeof one.id === "string" && one.status !== "deleted" && one.status !== "pending_deletion") ?? null;
  }

  private run<T>(operation: string, attempt: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const { log, sleep, policy } = this.options;
    return callProvider({ provider: this.name, operation, log, sleep, policy }, attempt);
  }

  private async call(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, signal: AbortSignal, body?: object): Promise<unknown> {
    const res = await this.fetch(`${CLOUDFLARE_API_URL}/zones/${encodeURIComponent(this.options.zoneId)}/custom_hostnames${path}`, {
      method,
      headers: { authorization: `Bearer ${this.options.apiToken}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
    const answer = (await res.json().catch(() => null)) as Answer | null;
    // Gone between the look and the delete is what was asked for.
    if (method === "DELETE" && (res.ok || res.status === 404)) return null;
    if (!res.ok) throw errorFor(res.status, answer);
    if (!answer || answer.result === undefined || answer.result === null) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
    return answer.result;
  }
}

function stateOf({ status, ssl }: CustomHostname): HostnameState {
  if (typeof status !== "string" || !ROUTED.has(status)) return "waiting";
  return typeof ssl?.status === "string" && SECURED.has(ssl.status) ? "live" : "securing";
}

function errorFor(status: number, answer: Answer | null): ProviderError {
  const code = answer?.errors?.[0]?.code;
  const options = { vendorCode: typeof code === "number" ? String(code) : undefined };
  if (status === 401 || status === 403) return new ProviderRejected(ProviderErrorCode.authFailed, options);
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, options);
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, options);
  // Which code says what is not documented: the vendor's own is kept for the logs.
  return new ProviderRejected(StoreDomainErrorCode.hostnameRefused, options);
}

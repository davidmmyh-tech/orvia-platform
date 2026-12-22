import { recordingLog } from "../../contract/recording-log";
import { ProviderErrorCode } from "../../provider-error";
import { describeStoreDomainContract } from "../contract/store-domains.contract";
import { createStoreDomains } from "../store-domains.registry";
import { StoreDomainErrorCode } from "../store-domains.port";
import { CLOUDFLARE_API_URL, CloudflareStoreDomains } from "./cloudflare.adapter";

const TOKEN = "test-token-not-real-0000000000000000";
const ZONE = "0123456789abcdef0123456789abcdef";
const TARGET = "domains.stores.example.com";

interface Kept {
  id: string;
  hostname: string;
  status: string;
  ssl: { status: string; method: string; type: string };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ok = (result: unknown) => json(200, { success: true, errors: [], messages: [], result });
const failed = (status: number, code: number) => json(status, { success: false, errors: [{ code, message: "Test" }], messages: [], result: null });

/** Custom hostnames in memory, in the shapes of the API's reference (read 2026-12-21), and DNS beside them. */
function fake(log = recordingLog()) {
  const kept = new Map<string, Kept>();
  const txt = new Map<string, string[]>();
  const pointed = new Set<string>();
  const requests: Array<{ method: string; path: string; body: Record<string, unknown> | null }> = [];
  let answers: Response[] = [];
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(`${CLOUDFLARE_API_URL}/zones/${ZONE}/custom_hostnames`, "");
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    requests.push({ method: init?.method ?? "GET", path, body });
    if (new Headers(init?.headers).get("authorization") !== `Bearer ${TOKEN}`) return failed(403, 10000);
    const next = answers.shift();
    if (next) return next;
    if (init?.method === "POST") {
      const hostname = String(body!.hostname);
      if ([...kept.values()].some((one) => one.hostname === hostname)) return failed(409, 1406);
      const one: Kept = { id: `00000000-0000-4000-8000-${String(kept.size + 1).padStart(12, "0")}`, hostname, status: pointed.has(hostname) ? "active" : "pending", ssl: { status: "pending_validation", method: "http", type: "dv" } };
      kept.set(one.id, one);
      return ok(one);
    }
    if (init?.method === "PATCH") {
      const one = kept.get(path.slice(1));
      if (!one) return failed(404, 1436);
      if (pointed.has(one.hostname)) one.status = "active";
      return ok(one);
    }
    if (init?.method === "DELETE") return kept.delete(path.slice(1)) ? json(200, { id: path.slice(1) }) : failed(404, 1436);
    const asked = new URL(`http://x/${path}`).searchParams.get("hostname");
    return ok([...kept.values()].filter((one) => one.hostname === asked));
  }) as typeof globalThis.fetch;
  const provider = new CloudflareStoreDomains({
    apiToken: TOKEN,
    zoneId: ZONE,
    target: TARGET,
    log,
    fetch,
    sleep: () => Promise.resolve(),
    dns: { txt: (name) => Promise.resolve(txt.get(name) ?? []), cname: (name) => Promise.resolve(pointed.has(name) ? [TARGET] : []) },
  });
  const change = (hostname: string, with_: (one: Kept) => void) => [...kept.values()].filter((one) => one.hostname === hostname).forEach(with_);
  return { provider, kept, txt, pointed, requests, change, answer: (...next: Response[]) => (answers = next), log };
}

describeStoreDomainContract("cloudflare", (log) => {
  const { provider, txt, pointed, change } = fake(log as ReturnType<typeof recordingLog>);
  return {
    provider,
    prove: (name, value, there) => void (there ? txt.set(name, ["v=spf1 -all", value]) : txt.delete(name)),
    point: (hostname, here) => {
      if (here) pointed.add(hostname);
      else pointed.delete(hostname);
      change(hostname, (one) => (one.status = here ? "active" : "moved"));
    },
    secure: (hostname) => change(hostname, (one) => (one.ssl.status = "active")),
  };
});

describe("CloudflareStoreDomains", () => {
  it("asks for a certificate validated over HTTP, made once, by the hostname's exact name", async () => {
    const { provider, requests } = fake();
    await provider.connect("shop.example.com");
    await provider.connect("shop.example.com");
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual(["GET ?hostname=shop.example.com", "POST ", "GET ?hostname=shop.example.com", expect.stringMatching(/^PATCH \/[0-9a-f-]+$/)]);
    expect(requests[1]!.body).toEqual({ hostname: "shop.example.com", ssl: { method: "http", type: "dv" } });
  });

  it("asks Cloudflare to check again a hostname made before the merchant's record pointed here, and leaves a live one alone", async () => {
    const { provider, pointed, requests, change } = fake();
    expect(await provider.connect("www.late.example")).toBe("waiting");
    pointed.add("www.late.example");
    expect(await provider.connect("www.late.example")).toBe("securing");
    expect(requests.filter((one) => one.method === "PATCH")).toEqual([{ method: "PATCH", path: expect.stringMatching(/^\/[0-9a-f-]+$/), body: { ssl: { method: "http", type: "dv" } } }]);
    change("www.late.example", (one) => (one.ssl.status = "active"));
    const before = requests.length;
    expect(await provider.connect("www.late.example")).toBe("live");
    expect(requests.slice(before).map((one) => one.method)).toEqual(["GET"]);
  });

  it("never touches another hostname the filter answered", async () => {
    const { provider, answer, requests } = fake();
    answer(ok([{ id: "00000000-0000-4000-8000-000000000009", hostname: "other.example.com", status: "active", ssl: { status: "active" } }]));
    await provider.remove("shop.example.com");
    expect(requests.map(({ method }) => method)).toEqual(["GET"]);
  });

  it("reads a certificate being renewed as live, and one that expired as securing", async () => {
    const { provider, change, pointed } = fake();
    pointed.add("shop.example.com");
    await provider.connect("shop.example.com");
    change("shop.example.com", (one) => (one.ssl.status = "pending_expiration"));
    expect(await provider.state("shop.example.com")).toBe("live");
    change("shop.example.com", (one) => (one.ssl.status = "expired"));
    expect(await provider.state("shop.example.com")).toBe("securing");
  });

  it("answers null for a hostname it gave up on", async () => {
    const { provider, change } = fake();
    await provider.connect("shop.example.com");
    change("shop.example.com", (one) => (one.status = "deleted"));
    expect(await provider.state("shop.example.com")).toBeNull();
  });

  it("maps errors: tries again when away, and not when refused", async () => {
    const away = fake();
    away.answer(failed(503, 1000), ok([]));
    expect(await away.provider.state("shop.example.com")).toBeNull();
    const limited = fake();
    limited.answer(failed(429, 1015), failed(429, 1015), failed(429, 1015));
    await expect(limited.provider.state("shop.example.com")).rejects.toMatchObject({ name: "ProviderUnavailable", errorCode: ProviderErrorCode.rateLimited });
    const refused = fake();
    refused.answer(ok([]), failed(400, 1407));
    await expect(refused.provider.connect("shop.example.com")).rejects.toMatchObject({ name: "ProviderRejected", errorCode: StoreDomainErrorCode.hostnameRefused, vendorCode: "1407" });
    const noKey = fake();
    noKey.answer(failed(403, 10000));
    await expect(noKey.provider.state("shop.example.com")).rejects.toMatchObject({ errorCode: ProviderErrorCode.authFailed });
  });

  it("never logs the token", async () => {
    const { provider, log } = fake();
    await provider.connect("shop.example.com");
    expect(log.text()).not.toContain(TOKEN);
  });

  it("is not built without its token, zone and target", () => {
    const config = { SIMULATIONS_ENABLED: false, STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: false, STORE_DOMAINS_PROVIDER: "cloudflare" as const, STORE_DOMAINS_PROVIDER_API_KEY: TOKEN, STORE_DOMAINS_PROVIDER_ZONE: ZONE, STORE_DOMAINS_TARGET: undefined };
    expect(() => createStoreDomains(config, recordingLog())).toThrow(/STORE_DOMAINS_TARGET/);
    expect(createStoreDomains({ ...config, STORE_DOMAINS_TARGET: TARGET }, recordingLog())?.target).toBe(TARGET);
  });
});

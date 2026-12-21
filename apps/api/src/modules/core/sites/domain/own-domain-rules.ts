import { randomBytes } from "node:crypto";
import { domainToASCII } from "node:url";
import { parse } from "tldts";
import type { HostnameState } from "@/infra/providers/store-domains/store-domains.port";

/**
 * A merchant's own domain, decided with no database and no clock of its own
 * (docs/features/sites/own-domains.md): what a person may type, the records they add, when a
 * domain is looked at again, and what a check's answer means.
 */

/** How long a domain may wait to be proved, and then to be connected. Not proved: forgotten. Not connected: stopped. */
export const DOMAIN_WAIT_DAYS = 7;
const MINUTE = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE;
/** While a person is likely at it, records are looked for often; later, now and then. */
const EAGER_MS = 60 * MINUTE;
const EAGER_EVERY_MS = 2 * MINUTE;
const PATIENT_EVERY_MS = 15 * MINUTE;
/** A live domain is looked at this often; after one failed look, sooner, before anything is changed. */
const LIVE_EVERY_MS = 30 * MINUTE;
const CONFIRM_AFTER_MS = 2 * MINUTE;
/** A person's "check now" within this of the last look is answered with that look. */
export const CHECK_AGAIN_MS = 10 * 1000;

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export type HostnameRefusal = "invalid" | "reserved";
export interface OwnHostname {
  /** Where the store opens: always under a domain, never the bare domain itself. */
  hostname: string;
  /** The domain its owner registered. */
  domain: string;
}

/** The registered domain a hostname is under, or null when it is not under one people can register. */
export function registeredDomain(hostname: string): string | null {
  const { domain, isIcann, isPrivate, isIp } = parse(hostname, { allowPrivateDomains: true });
  return domain && !isIp && (isIcann || isPrivate) ? domain : null;
}

/**
 * What a person typed or pasted, as a hostname: a whole address is taken for its host, and an
 * Arabic domain becomes its ASCII form. A bare domain cannot hold the record a store needs at
 * most domain companies, so it means its `www`. `platform`: the domains that are Orvistra's own.
 */
export function readOwnHostname(typed: string, platform: readonly string[]): OwnHostname | HostnameRefusal {
  const host = typed
    .trim()
    .replace(/^[a-z]+:\/\//i, "")
    .split(/[/?#]/)[0]!
    .replace(/\.$/, "");
  const name = domainToASCII(host).toLowerCase();
  if (!name || name.length > 253 || !name.split(".").every((label) => LABEL.test(label))) return "invalid";
  if (platform.some((own) => name === own || name.endsWith(`.${own}`))) return "reserved";
  const domain = registeredDomain(name);
  if (!domain) return "invalid";
  return { hostname: name === domain ? `www.${domain}` : name, domain };
}

/** The domains no merchant can connect: where stores, the dashboard and the API are. `values`: hostnames or addresses; those not set are left out. */
export function platformDomains(values: ReadonlyArray<string | undefined>): string[] {
  const hosts = values.filter((value): value is string => Boolean(value)).map((value) => (value.includes("://") ? new URL(value).hostname : value));
  return [...new Set(hosts.map((host) => registeredDomain(host) ?? host))];
}

export const newProofToken = (): string => randomBytes(16).toString("hex");
export const proofName = (domain: string): string => `_orvistra.${domain}`;
export const proofValue = (token: string): string => `orvistra-verify=${token}`;

export const DOMAIN_RECORD_PURPOSES = ["proof", "route"] as const;
export interface DomainRecord {
  /** `proof`: whose domain it is. `route`: sends visitors to the store. */
  purpose: (typeof DOMAIN_RECORD_PURPOSES)[number];
  type: "TXT" | "CNAME";
  /** The record's whole name. */
  name: string;
  /** The same without the domain, as most domain companies ask for it. */
  host: string;
  value: string;
  found: boolean;
}

interface Standing {
  hostname: string;
  proofToken: string;
  status: "unproved" | "connecting" | "live" | "stopped";
  problem: string | null;
  provedAt: Date | null;
}

/** The two records the merchant adds, each with whether the last look found it. */
export function recordsOf(row: Standing, target: string): DomainRecord[] {
  const domain = registeredDomain(row.hostname) ?? row.hostname;
  const short = (name: string): string => name.slice(0, -(domain.length + 1));
  const proof = proofName(domain);
  return [
    { purpose: "proof", type: "TXT", name: proof, host: short(proof), value: proofValue(row.proofToken), found: row.provedAt !== null },
    { purpose: "route", type: "CNAME", name: row.hostname, host: short(row.hostname), value: target, found: row.status === "live" || row.problem === "securing" },
  ];
}

/** The bare domain to forward to the store, when the store is at its `www`. */
export function forwardFrom(hostname: string): string | null {
  const domain = registeredDomain(hostname);
  return domain && hostname === `www.${domain}` ? domain : null;
}

export const waitEnds = (since: Date): Date => new Date(since.getTime() + DOMAIN_WAIT_DAYS * DAY_MS);
/** Domains that began to wait before this have had their days. */
export const waitedSince = (now: Date): Date => new Date(now.getTime() - DOMAIN_WAIT_DAYS * DAY_MS);

/** When a domain that waits is looked at again. */
export const nextLook = (since: Date, now: Date): Date => new Date(now.getTime() + (now.getTime() - since.getTime() < EAGER_MS ? EAGER_EVERY_MS : PATIENT_EVERY_MS));
export const nextLiveLook = (now: Date): Date => new Date(now.getTime() + LIVE_EVERY_MS);
export const confirmLook = (now: Date): Date => new Date(now.getTime() + CONFIRM_AFTER_MS);

/** What a look at a live domain means: fine, a first failure (looked at again soon), or no longer there. */
export function liveVerdict(state: HostnameState | null, failedBefore: boolean): "fine" | "suspect" | "lost" {
  if (state === "live") return "fine";
  return failedBefore ? "lost" : "suspect";
}

/** The address of a store at its own hostname, with the scheme and port stores are served on (`STORES_PREVIEW_URL`, as `storeUrl`). */
export function ownUrl(hostname: string, previewBase: string | undefined): string | null {
  if (!previewBase) return null;
  const { protocol, port } = new URL(previewBase);
  return `${protocol}//${hostname}${port ? `:${port}` : ""}`;
}

/**
 * A merchant's own hostname for their store (docs/features/sites/own-domains.md), in our words:
 * reading the DNS records that prove a domain, and the service that routes a hostname to our
 * servers with a certificate. Modules inject STORE_DOMAINS and import only this file. Everything
 * is asked by hostname: the service's own id is never kept. Every call is safe to repeat.
 * Errors: ProviderRejected (will not work by retrying) or ProviderUnavailable (try again later).
 */
export const STORE_DOMAINS = Symbol("STORE_DOMAINS");

/** `disabled`: no store can open at its own domain. A real service is added here and in VENDOR_NAMES. */
export const STORE_DOMAIN_ADAPTER_NAMES = ["simulated", "disabled", "cloudflare"] as const;
export type StoreDomainAdapterName = (typeof STORE_DOMAIN_ADAPTER_NAMES)[number];

/** Operation names in provider logs. */
export const StoreDomainOperation = {
  proof: "store_domains.proof",
  pointing: "store_domains.pointing",
  connect: "store_domains.connect",
  state: "store_domains.state",
  remove: "store_domains.remove",
} as const;

/** Codes this capability adds to ProviderErrorCode. */
export const StoreDomainErrorCode = {
  /** The service will not take this hostname. */
  hostnameRefused: "store_domains_hostname_refused",
} as const;

/**
 * Where a hostname stands at the service.
 * `waiting`: visitors do not reach us through it (its record is missing or points elsewhere).
 * `securing`: they do, and its certificate is being issued. `live`: they do, with a certificate.
 */
export type HostnameState = "waiting" | "securing" | "live";

export interface StoreDomainProvider {
  readonly name: string;
  /** Asks no DNS and routes nothing: for local use and tests. */
  readonly simulated: boolean;
  /** What the merchant's CNAME record points to. */
  readonly target: string;
  /** Whether DNS holds a TXT record of this name with this value now. */
  hasProof(name: string, value: string): Promise<boolean>;
  /** Whether the hostname's CNAME record leads to `target`, as far as DNS says: false when a proxy hides it. */
  pointsHere(hostname: string): Promise<boolean>;
  /** Asks the service to route the hostname. One it already has is left as it is. It may cost money until removed. */
  connect(hostname: string): Promise<HostnameState>;
  /** Null: the service does not have it (never connected, or it gave up on it). */
  state(hostname: string): Promise<HostnameState | null>;
  /** Stops routing it. One the service does not have is already removed. */
  remove(hostname: string): Promise<void>;
}

/** The configured service, or null when own domains are not offered here. */
export type StoreDomainSlot = StoreDomainProvider | null;

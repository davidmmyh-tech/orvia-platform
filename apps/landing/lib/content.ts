import "server-only";
import {
  type ContactPage,
  type ContentByKey,
  type LegalDocument,
  localContent,
  localPackages,
  type PackageQuote,
  packageQuoteSchema,
  publicPackagesSchema,
  type PublicPackages,
  publishedContentSchema,
} from "@orvistra/content";
import { connection } from "next/server";
import type { ChosenPlan } from "./chosen-plan";

/**
 * Where the landing reads what staff edit (docs/features/landing-cms.md): the contact and legal pages, and pricing. The home page's own words are code (copy/). Pages render per request;
 * the CMS content is cached by Next under CONTENT_TAG until a publish revalidates it
 * (app/api/revalidate). Without CMS_API_URL (local), the copy in @orvistra/content is used.
 */
export const CONTENT_TAG = "cms-content";

const FETCH_TIMEOUT_MS = 5_000;
const FETCH_ATTEMPTS = 2;

/**
 * One cached read of the API, under CONTENT_TAG: a publish, or a package or price change
 * (billing/packages-and-prices.md), refreshes both reads at once. `maxAgeSeconds`: also read
 * again once the copy is that old, for what changes with no refresh.
 */
async function fetchCached<T>(url: string, parse: (data: unknown) => T, maxAgeSeconds?: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
    try {
      const res = await fetch(url, {
        cache: "force-cache",
        next: { tags: [CONTENT_TAG], ...(maxAgeSeconds ? { revalidate: maxAgeSeconds } : {}) },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (res.status >= 400 && res.status < 500 && res.status !== 429) throw new ApiRefusal(`${url} answered ${res.status}`);
      if (!res.ok) throw new Error(`CMS answered ${res.status}`);
      const body = (await res.json()) as { data?: unknown };
      // The API validates every publish with the same schemas; a mismatch means the API
      // and the landing run different versions of @orvistra/content.
      return parse(body.data);
    } catch (error) {
      if (error instanceof ApiRefusal) throw error;
      lastError = error;
    }
  }
  throw new Error(`Could not read ${url}`, { cause: lastError });
}

const apiPath = (apiUrl: string, path: string) => `${apiUrl.replace(/\/$/, "")}${path}`;

const fetchPublished = (apiUrl: string): Promise<ContentByKey> =>
  fetchCached(apiPath(apiUrl, "/v1/content/published"), (data) => publishedContentSchema.parse(data));

/**
 * Whether a plan can be bought (`subscriptionsOpen`) changes with no refresh: payments switched
 * on or off, new subscriptions paused. So the packages are read again once a minute.
 */
const PACKAGES_MAX_AGE_SECONDS = 60;

const fetchPackages = (apiUrl: string): Promise<PublicPackages> =>
  fetchCached(apiPath(apiUrl, "/v1/packages"), (data) => publicPackagesSchema.parse(data), PACKAGES_MAX_AGE_SECONDS);

/** The API answered that it will not: asking again gives the same answer. */
export class ApiRefusal extends Error {}

/**
 * What a package with extras comes to, as the API prices it (billing/packages-and-prices.md).
 * Kept like the packages, so a price change shows on both together. Null without CMS_API_URL.
 */
export async function getPackageQuote({ packageKey, period, workspaces, websites, creditBlocks }: ChosenPlan): Promise<PackageQuote | null> {
  const apiUrl = process.env.CMS_API_URL;
  if (!apiUrl) return null;
  const query = new URLSearchParams({ period, workspaces: String(workspaces), websites: String(websites), creditBlocks: String(creditBlocks) });
  return fetchCached(apiPath(apiUrl, `/v1/packages/${packageKey}/quote?${query}`), (data) => packageQuoteSchema.parse(data), PACKAGES_MAX_AGE_SECONDS);
}

/**
 * After a publish (app/api/revalidate): reads the content once, so the refresh runs now
 * instead of on the next visitor's request. Skipped without CMS_API_URL.
 */
export async function refreshContent(): Promise<void> {
  const apiUrl = process.env.CMS_API_URL;
  if (apiUrl) await Promise.all([fetchPublished(apiUrl), fetchPackages(apiUrl)]);
}

async function content(): Promise<ContentByKey> {
  // Render when a request comes in, never at build time: the build has no CMS to read.
  await connection();
  const apiUrl = process.env.CMS_API_URL;
  return apiUrl ? fetchPublished(apiUrl) : localContent;
}

/** The legal pages, by the last part of their address. */
export type LegalSlug = "privacy" | "terms" | "refund";

export async function getLegalDocument(slug: LegalSlug): Promise<LegalDocument> {
  return (await content())[`legal.${slug}`];
}

export async function getContactPage(): Promise<ContactPage> {
  return (await content()).contact;
}

/**
 * The pricing section: its text and the packages on sale, with their cards and prices
 * (edited on the admin's packages pages). Placeholders without CMS_API_URL.
 */
export async function getPackages(): Promise<PublicPackages> {
  await connection();
  const apiUrl = process.env.CMS_API_URL;
  return apiUrl ? fetchPackages(apiUrl) : localPackages;
}

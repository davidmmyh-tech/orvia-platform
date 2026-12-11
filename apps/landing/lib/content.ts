import "server-only";
import {
  type ContactPage,
  type ContentByKey,
  type LandingContent,
  type LegalDocument,
  localContent,
  type Locale,
  type Pricing,
  publishedContentSchema,
} from "@orvia/content";
import { connection } from "next/server";

/**
 * Where the landing reads its copy (docs/features/landing-cms.md). Pages render per request;
 * the CMS content is cached by Next under CONTENT_TAG until a publish revalidates it
 * (app/api/revalidate). Without CMS_API_URL (local), the copy in @orvia/content is used.
 */
export const CONTENT_TAG = "cms-content";

const FETCH_TIMEOUT_MS = 5_000;
const FETCH_ATTEMPTS = 2;

async function fetchPublished(apiUrl: string): Promise<ContentByKey> {
  const url = `${apiUrl.replace(/\/$/, "")}/v1/content/published`;
  let lastError: unknown;
  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
    try {
      const res = await fetch(url, {
        cache: "force-cache",
        next: { tags: [CONTENT_TAG] },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`CMS answered ${res.status}`);
      const body = (await res.json()) as { data?: unknown };
      // The API validates every publish with the same schemas; a mismatch means the API
      // and the landing run different versions of @orvia/content.
      return publishedContentSchema.parse(body.data);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Could not read CMS content from ${url}`, { cause: lastError });
}

/**
 * After a publish (app/api/revalidate): reads the content once, so the refresh runs now
 * instead of on the next visitor's request. Skipped without CMS_API_URL.
 */
export async function refreshContent(): Promise<void> {
  const apiUrl = process.env.CMS_API_URL;
  if (apiUrl) await fetchPublished(apiUrl);
}

async function content(): Promise<ContentByKey> {
  // Render when a request comes in, never at build time: the build has no CMS to read.
  await connection();
  const apiUrl = process.env.CMS_API_URL;
  return apiUrl ? fetchPublished(apiUrl) : localContent;
}

export async function getLandingContent(locale: Locale): Promise<LandingContent & { locale: Locale }> {
  return { ...(await content()).landing, locale };
}

export async function getLegalDocument(slug: "privacy" | "terms"): Promise<LegalDocument> {
  return (await content())[`legal.${slug}`];
}

export async function getContactPage(): Promise<ContactPage> {
  return (await content()).contact;
}

export async function getPricing(): Promise<Pricing> {
  return (await content()).pricing;
}

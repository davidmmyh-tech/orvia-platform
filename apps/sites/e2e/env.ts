import { resolve } from "node:path";

/**
 * The sites e2e run's own world, apart from your dev servers and data and from the other apps'
 * e2e runs: its own database, Redis db, API (:4120) and sites server (:3101).
 * Override with SITES_E2E_DATABASE_URL / SITES_E2E_REDIS_URL.
 */
export const API_PORT = 4120;
export const SITES_PORT = 3101;
/** Stores answer at `<slug>.localhost:<port>`: a browser sends every `*.localhost` name to this machine. */
export const STORES_DOMAIN = "localhost";
export const E2E_DATABASE_URL = process.env.SITES_E2E_DATABASE_URL ?? "postgresql://orvia:orvia@localhost:5432/orvia_sites_e2e";
export const E2E_REDIS_URL = process.env.SITES_E2E_REDIS_URL ?? "redis://localhost:6379/15";
/** Fake: only this run's API and sites server share it. */
export const INTERNAL_KEY = "e2e-storefront-internal-key-not-real";

export const API_DIR = resolve(__dirname, "../../api");

export const storeUrl = (slug: string, path = "/"): string => `http://${slug}.${STORES_DOMAIN}:${String(SITES_PORT)}${path}`;
export const storeHost = (slug: string): string => `${slug}.${STORES_DOMAIN}:${String(SITES_PORT)}`;
/** The sites server by its plain address, for requests that name their host in a header. */
export const SERVER_URL = `http://localhost:${String(SITES_PORT)}`;
export const API_URL = `http://localhost:${String(API_PORT)}`;

/** The two stores every run starts with (e2e/global-setup.ts). */
/** Seals stores' gateway keys in the e2e API (STORE_SECRETS_KEY). Fake. */
export const STORE_SECRETS_KEY = "dGVzdC1zdG9yZS1zZWNyZXRzLWtleS1ub3QtcmVhbCE=";
/** The first store's simulated gateway key: the simulator takes any key that starts with sim_sk_. */
export const STORE_1_GATEWAY_KEY = "sim_sk_e2e-store-1-not-real";
export const STORE_1 = { id: "00000000-0000-4000-8000-0000000000c1", slug: "test-store-1", language: "en", languages: ["en", "ar"] };
/** The first store's preview link: its own, so a test that resets the draft's link never meets it. The token is fake and fixed. */
export const STORE_1_PREVIEW_TOKEN = "e2e-preview-token-not-real-000000000000000P";
/** The second store's language is Arabic. */
export const STORE_2 = { id: "00000000-0000-4000-8000-0000000000c2", slug: "test-store-2", language: "ar", languages: ["ar"] };
/** A third store, set up and never published, with a preview link. The token is fake and fixed. */
export const DRAFT_STORE = { id: "00000000-0000-4000-8000-0000000000c3", slug: "test-store-3", previewToken: "e2e-preview-token-not-real-000000000000000A" };
/** Published, in a workspace that has no website: what a visitor meets is the "unavailable" page. */
export const UNAVAILABLE_STORE = { id: "00000000-0000-4000-8000-0000000000c4", slug: "test-store-4" };
/** Published and public, for the test that takes a store down and puts it back: no other test visits it. */
export const TOGGLED_STORE = { id: "00000000-0000-4000-8000-0000000000c5", slug: "test-store-5" };
/** Published, paid for, and suspended by staff: gone for visitors, its preview too. The token is fake and fixed. */
export const SUSPENDED_STORE = { id: "00000000-0000-4000-8000-0000000000c6", slug: "test-store-6", previewToken: "e2e-preview-token-not-real-000000000000000S" };
/** Published in an account whose plan includes an own domain, and open at one. Its own account, so no other store changes with it. */
export const DOMAIN_STORE = { id: "00000000-0000-4000-8000-0000000000c7", slug: "test-store-7", hostname: "www.test-brand-7.com" };
/** Published in the one-product template, Showcase, with a small catalog of its own: it sells the first of it (docs/features/sites/templates.md). */
export const SHOWCASE_STORE = { id: "00000000-0000-4000-8000-0000000000c8", slug: "test-showcase", bowl: "/products/test-bowl-0a1b2d01", page: "/pages/test-gifts" };
/** Published in the template for many products, Bazaar: a lamp with nothing to choose, and a shirt in two sizes that asks a name to print. */
export const BAZAAR_STORE = { id: "00000000-0000-4000-8000-0000000000ca", slug: "test-bazaar" };
/** Published in English and Arabic with its chat on all day, for shoppers' messages and chats (docs/features/sites/messages.md): no other test visits it. */
export const MESSAGES_STORE = { id: "00000000-0000-4000-8000-0000000000c9", slug: "test-messages" };
/** The first store's custom pages: one public and in its menu, one still a draft. */
export const CUSTOM_PAGE = { slug: "winter-sale", draftSlug: "not-yet" };
/** An address the first store gave up and still holds. */
export const OLD_SLUG = "test-store-old";
/** Stands in for the dashboard: the one origin whose frame a preview listens to. No server answers there; a test serves its page itself. */
export const EDITOR_ORIGIN = "http://editor.test";
export const previewUrl = (token: string, path = ""): string => `http://preview.${STORES_DOMAIN}:${String(SITES_PORT)}/${token}${path}`;
/** The preview host, for a request sent by the test itself (which cannot look the name up). */
export const PREVIEW_HOST = new URL(previewUrl("x")).host;

/**
 * The first store's catalog (e2e/global-setup.ts), priced in EGP: a tote in two sizes (small 450 and
 * in stock; large 500, on sale at 400, sold out), a backpack at 1200, both in "bags"; a pouch in no
 * category, which one test reprices; and a product that is not published.
 */
export const CATALOG = {
  category: "bags",
  tote: { id: "0a1b2c3d-0000-4000-8000-000000000001", path: "/products/test-tote-0a1b2c3d", small: "0a1b2c3d-0000-4000-8000-0000000000a1", large: "0a1b2c3d-0000-4000-8000-0000000000a2" },
  backpack: { path: "/products/test-backpack-0a1b2c3e" },
  pouch: { path: "/products/test-pouch-0a1b2c3f", variant: "0a1b2c3f-0000-4000-8000-0000000000a1" },
  hidden: { path: "/products/test-hidden-0a1b2c40" },
};

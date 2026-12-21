import { BASE_DATABASE_URL, BASE_REDIS_URL, workerDatabaseUrl, workerRedisUrl } from "./worker-stores";

// Set in code, not in the script, so it works on Windows (SETUP.md step 3).
process.env.LOG_LEVEL ??= "silent";
process.env.NODE_ENV ??= "test";
process.env.APP_ENV ??= "local";
// Tests run on the simulators (email, payments); nothing else switches them on.
process.env.SIMULATIONS_ENABLED = "true";
// No Cloudflare in tests: sign-up is from Egypt unless a test sends another CF-IPCountry.
process.env.SIGNUP_DEV_COUNTRY = "EG";
// No wait in tests, whatever a local .env says.
process.env.SIMULATIONS_DELAY_MS = "0";
process.env.EMAIL_PROVIDER_SIMULATION_ENABLED = "true";
process.env.PAYMENTS_PROVIDER_SIMULATION_ENABLED = "true";
process.env.AI_PROVIDER_SIMULATION_ENABLED = "true";
// AI replies come from the simulator, never a real model (ai-and-chat.md).
process.env.AI_TEXT_PROVIDER = "simulated";
process.env.AI_ACCOUNT_PROVIDER = "simulated";
// Images and 3D models too (ai-media.md).
process.env.AI_MEDIA_PROVIDER = "simulated";
// Files stay in memory (forced): tests never write to a local .env's storage folder.
process.env.STORAGE_PROVIDER_SIMULATION_ENABLED = "true";
process.env.STORAGE_PROVIDER = "simulated";
process.env.STORAGE_LOCAL_DIR = "";
// Social accounts and posts go nowhere (forced): the simulator, with no key (social-publishing.md).
process.env.SOCIAL_PROVIDER_SIMULATION_ENABLED = "true";
process.env.SOCIAL_PROVIDER = "simulated";
process.env.SOCIAL_PROVIDER_API_KEY = "";
// Signs simulated social webhooks. Fake.
process.env.SOCIAL_PROVIDER_WEBHOOK_SECRET = "whsec_dGVzdC1zb2NpYWwtd2ViaG9vay1zZWNyZXQtbm90LXJlYWw=";
// Store gateways take no money (forced): the simulator only, with a fake key to seal their keys.
process.env.STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED = "true";
process.env.STORE_PAYMENTS_PROVIDERS = "simulated";
process.env.STORE_SECRETS_KEY = "dGVzdC1zdG9yZS1zZWNyZXRzLWtleS1ub3QtcmVhbCE=";
// Own domains ask no DNS and no service (forced): the simulator, with no key.
process.env.STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED = "true";
process.env.STORE_DOMAINS_PROVIDER = "simulated";
process.env.STORE_DOMAINS_PROVIDER_API_KEY = "";
process.env.STORE_DOMAINS_PROVIDER_ZONE = "";
process.env.STORE_DOMAINS_TARGET = "";
// Forced (not ??=): a real provider or key in the shell or a local .env never reaches the tests.
process.env.AI_PROVIDER_API_KEY = "";
process.env.EMAIL_PROVIDER_API_KEY = "";
process.env.PAYMENTS_PROVIDER_API_KEY = "";
process.env.PAYMENTS_PROVIDER_WEBHOOK_SECRET = "";
process.env.EMAIL_PROVIDER = "simulated";
process.env.PAYMENTS_PROVIDER = "simulated";
// One database and one Redis db per Jest worker (test/worker-stores.ts). The base is kept apart, so
// a worker that sets this up twice does not add its number twice.
process.env.TEST_DATABASE_BASE_URL ??= process.env.DATABASE_URL ?? BASE_DATABASE_URL;
process.env.TEST_REDIS_BASE_URL ??= process.env.REDIS_URL ?? BASE_REDIS_URL;
const worker = Number(process.env.JEST_WORKER_ID ?? "1");
process.env.DATABASE_URL = workerDatabaseUrl(process.env.TEST_DATABASE_BASE_URL, worker);
process.env.REDIS_URL = workerRedisUrl(process.env.TEST_REDIS_BASE_URL, worker);
// The cache shares the test Redis db (forced), so the flush between tests empties rate limits and cached reads too.
process.env.CACHE_REDIS_URL = process.env.REDIS_URL;
// Forced: tests send no traces, whatever a local .env says.
process.env.TELEMETRY_OTLP_ENDPOINT = "";
// The admin app's origin; /v1/admin/* refuses others (test/integration/isolation.int-spec.ts).
process.env.ADMIN_ORIGINS ??= "http://admin.test";
// The dashboard; customer routes refuse other origins, and email links point here.
process.env.DASHBOARD_URL ??= "http://dashboard.test";
// The stores domain, so a store's address can be asserted (store.int-spec.ts). Fake.
process.env.STORES_DOMAIN = "stores.test";
process.env.STORES_PREVIEW_URL = "https://preview.stores.test";
// The sites app is never called from tests.
process.env.SITES_REVALIDATE_URL = "";
// The sites app's key for /v1/storefront/* (storefront-access.int-spec.ts), and the one before it. Fake.
process.env.STOREFRONT_INTERNAL_KEY = "test-storefront-internal-key-current-not-real";
process.env.STOREFRONT_INTERNAL_KEY_PREVIOUS = "test-storefront-internal-key-previous-not-real";
// Signs simulated email webhooks (admin-views-bounces-and-recovery.int-spec.ts). Fake.
// Signs simulated payment events (subscriptions-and-payments.int-spec.ts). Fake.
process.env.PAYMENTS_SIMULATOR_SECRET ??= "test-payments-simulator-secret-not-real";
process.env.EMAIL_WEBHOOK_SECRET ??= "whsec_dGVzdC13ZWJob29rLXNlY3JldC1ub3QtcmVhbA==";

/**
 * Tests never reach an outside service. Adapters take a fake `fetch` in their specs; anything that
 * falls through to the real one may only call this machine.
 */
const realFetch = globalThis.fetch;
globalThis.fetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error(`Tests must not call an outside service (${url.host}). Use the simulator or pass a fake fetch.`);
  return realFetch(input, init);
}) as typeof fetch;

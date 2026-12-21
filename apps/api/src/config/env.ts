import { z } from "zod";
import { EMAIL_PROVIDER_NAMES } from "@/infra/providers/email/email-provider.port";
import { TEXT_MODEL_ADAPTER_NAMES, TEXT_MODEL_DEFAULT_PROVIDER } from "@/infra/providers/ai/text-model.port";
import { AI_ACCOUNT_ADAPTER_NAMES, AI_ACCOUNT_DEFAULT_PROVIDER } from "@/infra/providers/ai-account/ai-account.port";
import { MEDIA_ADAPTER_NAMES, MEDIA_DEFAULT_PROVIDER } from "@/infra/providers/media/media.port";
import { PAYMENT_ADAPTER_NAMES } from "@/infra/providers/payments/payment-provider.port";
import { STORAGE_ADAPTER_NAMES } from "@/infra/providers/storage/file-storage.port";
import { SOCIAL_ADAPTER_NAMES, SOCIAL_DEFAULT_PROVIDER } from "@/infra/providers/social/social.port";
import { STORE_DOMAIN_ADAPTER_NAMES } from "@/infra/providers/store-domains/store-domains.port";
import { STORE_GATEWAY_NAMES } from "@/infra/providers/store-payments/store-payments.port";

/** An optional value where an empty string (`KEY=` in an env file) means unset. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

/**
 * Every env var the API and worker read. The process refuses to start when one
 * is missing or invalid. Code reads config through AppConfig, never process.env.
 */
/** A provider that is neither the simulator nor switched off. Vendor names stay in `infra/providers`. */
const real = (name: string | undefined): boolean => name !== undefined && name !== "simulated" && name !== "disabled";

/** Each provider setting with its capability's simulator switch. */
const SIMULATION_SWITCHES = [
  ["EMAIL_PROVIDER", "EMAIL_PROVIDER_SIMULATION_ENABLED"],
  ["PAYMENTS_PROVIDER", "PAYMENTS_PROVIDER_SIMULATION_ENABLED"],
  ["AI_TEXT_PROVIDER", "AI_PROVIDER_SIMULATION_ENABLED"],
  ["AI_ACCOUNT_PROVIDER", "AI_PROVIDER_SIMULATION_ENABLED"],
  ["AI_MEDIA_PROVIDER", "AI_PROVIDER_SIMULATION_ENABLED"],
  ["STORAGE_PROVIDER", "STORAGE_PROVIDER_SIMULATION_ENABLED"],
  ["SOCIAL_PROVIDER", "SOCIAL_PROVIDER_SIMULATION_ENABLED"],
  ["STORE_DOMAINS_PROVIDER", "STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED"],
] as const;

export const envSchema = z
  .object({
    /** Behaviour depends on APP_ENV or explicit flags, never on NODE_ENV. */
    APP_ENV: z.enum(["local", "staging", "production"]),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
    DATABASE_URL: z.url(),
    /**
     * Connections this process may hold (docs/architecture.md, Postgres). Every API copy and worker has
     * its own pool: their sum must stay under Postgres's max_connections, with room for migrations and backups.
     */
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    /** Postgres cancels a statement that runs longer than this. Set it higher for the worker, where retention and exports run. */
    DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600_000).default(30_000),
    /** Queues, sessions, sign-in limits, quotas and counters: a Redis that never evicts and keeps its data on disk. */
    REDIS_URL: z.url(),
    /**
     * Cached reads and request rate-limit windows: a Redis that may drop any key (allkeys-lru, nothing on disk).
     * Required outside local, and a separate instance from REDIS_URL there, so a full cache can never stop
     * jobs or sign-ins. Unset locally: REDIS_URL serves both.
     */
    CACHE_REDIS_URL: optional(z.url()),
    /**
     * Where traces and errors are sent, as OTLP over HTTP (docs/architecture.md, Telemetry), for example
     * https://collector.example.com/v1/traces. Unset: nothing is traced or sent.
     */
    TELEMETRY_OTLP_ENDPOINT: optional(z.url()),
    /** Headers the collector asks for, as `name=value,name=value` (usually its key). Never logged. */
    TELEMETRY_OTLP_HEADERS: optional(z.string()),
    /** The share of requests traced, 0 to 1. */
    TELEMETRY_SAMPLE_RATIO: z.coerce.number().min(0).max(1).default(1),
    /** Origins allowed to call the API with cookies: the dashboard and admin of this environment. */
    CORS_ORIGINS: csv,
    /**
     * The admin app's origins, the only ones /v1/admin/* accepts. Must also be in CORS_ORIGINS.
     * Empty locally allows any origin.
     */
    ADMIN_ORIGINS: csv,
    /** Parent domain for the CSRF cookie, which app.<domain> and admin.<domain> read. Session cookies never use it. Unset locally. */
    COOKIE_DOMAIN: z.string().optional(),
    /**
     * The dashboard's address, for links in emails (verify, reset, email change). Its origin is
     * the only one customer routes accept (customer-accounts/README.md, isolation). https outside local.
     */
    DASHBOARD_URL: z.url().default("http://localhost:5173"),
    /**
     * Sign-up is open from Egypt only, by Cloudflare's CF-IPCountry header (plan 14). Locally and in
     * tests there is no Cloudflare: this two-letter code stands in when the header is missing (EG to
     * sign up). Refused in production, where a missing header is refused.
     */
    SIGNUP_DEV_COUNTRY: z.preprocess((value) => (value === "" ? undefined : value), z.string().regex(/^[A-Z]{2}$/).optional()),
    /** Proxy hops in front of the API (1 on the server, behind the tunnel). 0 locally. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /**
     * The domain every store's host ends with, without a scheme or a port (the sites app's
     * STORES_DOMAIN): the API uses it only to tell the dashboard a store's address. Unset: no address is told.
     */
    STORES_DOMAIN: z.preprocess((value) => (value === "" ? undefined : value), z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)*$/).optional()),
    /**
     * Where the sites app serves previews: the fixed preview host of the stores domain, with its
     * scheme and port (docs/features/sites/preview.md), for example http://preview.localhost:3001.
     * Unset: no preview link is given (`preview_unavailable`).
     */
    STORES_PREVIEW_URL: z.preprocess((value) => (value === "" ? undefined : value), z.url().optional()),
    /**
     * The sites app's revalidate endpoint, called when a store is published, unpublished or
     * changes its address (docs/features/sites/publishing.md), on the internal network
     * (http://sites:3001/api/revalidate), with STOREFRONT_INTERNAL_KEY. Unset: those calls are
     * skipped, and a change shows when the sites app's own time limits pass.
     */
    SITES_REVALIDATE_URL: z.preprocess((value) => (value === "" ? undefined : value), z.url().optional()),
    /**
     * The key the sites app sends with every call to /v1/storefront/* (docs/features/sites/request-path.md):
     * the same value as its own STOREFRONT_INTERNAL_KEY. Unset: every storefront route is refused.
     */
    STOREFRONT_INTERNAL_KEY: z.preprocess((value) => (value === "" ? undefined : value), z.string().min(32).optional()),
    /** The key before the last change, still accepted, so the two sides can be changed one after the other. Emptied once both use the new one. */
    STOREFRONT_INTERNAL_KEY_PREVIOUS: z.preprocess((value) => (value === "" ? undefined : value), z.string().min(32).optional()),
    SWAGGER_ENABLED: z.stringbool().default(false),
    /** Opens first-time setup on a server (docs/features/first-time-setup.md). Not needed locally. */
    SETUP_TOKEN: z.preprocess((value) => (value === "" ? undefined : value), z.string().min(32).optional()),
    /**
     * The landing's revalidate endpoint, called after a CMS publish (docs/features/landing-cms.md),
     * on the internal network (http://landing:3000/api/revalidate). Unset: those calls are skipped.
     */
    LANDING_REVALIDATE_URL: z.preprocess((value) => (value === "" ? undefined : value), z.url().optional()),
    /** Shared with the landing; sent as x-revalidate-secret. */
    LANDING_REVALIDATE_SECRET: z.preprocess((value) => (value === "" ? undefined : value), z.string().min(32).optional()),
    /**
     * The one switch for every simulator (email, payments): off, no simulator can be configured or
     * built, so nothing fake can stand in for a real service. Refused in production. On locally and in tests.
     */
    SIMULATIONS_ENABLED: z.stringbool().default(false),
    /**
     * Each capability's own simulator switch. A simulator runs only with its switch and
     * SIMULATIONS_ENABLED both on: two keys, so turning one on by mistake simulates nothing.
     */
    /** Every simulator: milliseconds it waits before each call answers, so loading states can be seen. */
    SIMULATIONS_DELAY_MS: z.coerce.number().int().min(0).max(5000).default(0),
    EMAIL_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    PAYMENTS_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    AI_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    STORAGE_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    SOCIAL_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: z.stringbool().default(false),
    /**
     * Who sends email: `simulated` (sends nothing; needs SIMULATIONS_ENABLED) or a real provider
     * (EMAIL_PROVIDER_NAMES). Unset: `simulated` with simulations on, else required. Production requires a real one.
     */
    EMAIL_PROVIDER: optional(z.enum(EMAIL_PROVIDER_NAMES)),
    /** Sender, for example `Orvistra <hello@mail.example.com>`, on a domain verified at the provider. Required with a real provider. */
    EMAIL_FROM: optional(z.string().min(3)),
    EMAIL_REPLY_TO: optional(z.email()),
    /** The address emails sent for a store come from (docs/features/commerce/orders.md), on a domain used only for stores. Unset: EMAIL_FROM's address. */
    EMAIL_STORES_FROM: optional(z.email()),
    /** The email provider's API key. Required with a real provider; the registry checks its shape. Never logged. */
    EMAIL_PROVIDER_API_KEY: optional(z.string().min(8)),
    /** Simulated email only: folder where each email is written as JSON, to open its links. */
    EMAIL_OUTBOX_DIR: optional(z.string()),
    /**
     * Signs the email provider's webhooks (bounces, complaints): its webhook signing secret,
     * `whsec_…`. Required with a real provider outside local. Unset: POST /v1/webhooks/email refuses everything.
     * Never logged.
     */
    EMAIL_WEBHOOK_SECRET: optional(z.string().regex(/^whsec_[A-Za-z0-9+/=]{16,}$/, "must be whsec_ followed by base64")),
    /**
     * The payment adapter (docs/features/billing/subscriptions-and-payments.md; Egypt only, plan 14):
     * `simulated` (takes no money; needs SIMULATIONS_ENABLED), `disabled` (refuses to start payments), or a real
     * provider (PAYMENT_ADAPTER_NAMES; needs PAYMENTS_PROVIDER_API_KEY).
     * Unset: `simulated` with simulations on, else `disabled`.
     */
    PAYMENTS_PROVIDER: optional(z.enum(PAYMENT_ADAPTER_NAMES)),
    /** The payment provider's secret key; its prefix picks test or live mode. Never logged. */
    PAYMENTS_PROVIDER_API_KEY: optional(z.string().min(8)),
    /** Signs the payment provider's events (its webhook endpoint's secret). Unset: its events are refused and payments settle by checks. Never logged. */
    PAYMENTS_PROVIDER_WEBHOOK_SECRET: optional(z.string().min(16)),
    /** Signs simulated payment events. Unset: POST /v1/payments/events/simulated refuses everything. Never logged. */
    PAYMENTS_SIMULATOR_SECRET: optional(z.string().min(32)),
    /**
     * The text model (docs/features/ai-and-chat.md): a real provider (TEXT_MODEL_ADAPTER_NAMES; needs AI_PROVIDER_API_KEY), `simulated`
     * (tests; needs SIMULATIONS_ENABLED) or `disabled` (AI actions refused). Switching provider is this setting.
     * Unset: the default real provider when AI_PROVIDER_API_KEY is set, else `simulated` with simulations on, else `disabled`.
     */
    AI_TEXT_PROVIDER: optional(z.enum(TEXT_MODEL_ADAPTER_NAMES)),
    /** The simulated model only: wait between pieces, so a stream can be watched and stopped. */
    AI_SIMULATOR_DELAY_MS: z.coerce.number().int().min(0).max(1000).default(0),
    /**
     * Whose prepaid balance is watched (docs/features/ai-and-chat.md, The gate): a real provider,
     * `simulated` (needs SIMULATIONS_ENABLED) or `disabled` (no paid provider in use).
     * Unset: the default real provider when AI_PROVIDER_API_KEY is set, else `simulated` with simulations on, else `disabled`.
     */
    AI_ACCOUNT_PROVIDER: optional(z.enum(AI_ACCOUNT_ADAPTER_NAMES)),
    /**
     * Who makes images and 3D models (docs/features/ai-media.md): a real provider (MEDIA_ADAPTER_NAMES; needs AI_PROVIDER_API_KEY),
     * `simulated` (tests; needs SIMULATIONS_ENABLED) or `disabled` (designs and 3D models refused).
     * Unset: the default real provider when AI_PROVIDER_API_KEY is set, else `simulated` with simulations on, else `disabled`.
     */
    AI_MEDIA_PROVIDER: optional(z.enum(MEDIA_ADAPTER_NAMES)),
    /** The AI provider's API key, for text, media and the account. Required with a real AI provider. Never logged, never sent to a browser. */
    AI_PROVIDER_API_KEY: optional(z.string().min(20)),
    /**
     * Where files are kept (docs/features/files-and-storage.md): `local` (a folder, STORAGE_LOCAL_DIR) or
     * `simulated` (in memory, tests only; needs SIMULATIONS_ENABLED). Unset: `local`.
     */
    STORAGE_PROVIDER: optional(z.enum(STORAGE_ADAPTER_NAMES)),
    /**
     * The folder `local` storage keeps files in: a volume that is backed up, and the same one for
     * every copy of the API and the worker. Unset on a developer's machine: `.storage`.
     */
    STORAGE_LOCAL_DIR: optional(z.string()),
    /**
     * Who connects social accounts and publishes posts (docs/features/social-publishing.md): a real provider
     * (SOCIAL_ADAPTER_NAMES; needs SOCIAL_PROVIDER_API_KEY), `simulated` (posts nowhere; needs SIMULATIONS_ENABLED) or
     * `disabled` (connecting and publishing refused). Switching provider is this setting.
     * Unset: the default real provider when SOCIAL_PROVIDER_API_KEY is set, else `simulated` with simulations on, else `disabled`.
     */
    SOCIAL_PROVIDER: optional(z.enum(SOCIAL_ADAPTER_NAMES)),
    /**
     * The gateways a merchant may connect for their store (docs/features/commerce/online-payment.md),
     * comma separated: STORE_GATEWAY_NAMES. `simulated` takes no money and needs SIMULATIONS_ENABLED and
     * STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED. Unset: `simulated` with both switches on, else none (online payment is not offered).
     */
    STORE_PAYMENTS_PROVIDERS: optional(csv.pipe(z.array(z.enum(STORE_GATEWAY_NAMES)))),
    /**
     * Encrypts each store's gateway keys (AES-256-GCM): 32 random bytes in base64 (`openssl rand -base64 32`).
     * Lost, every store must connect again; changed, the same. Unset: no gateway can be connected. Never logged.
     */
    STORE_SECRETS_KEY: optional(z.string().refine((value) => Buffer.from(value, "base64").length === 32, "must be 32 bytes in base64")),
    /**
     * Who routes a merchant's own domain to their store, with its certificate (docs/features/sites/own-domains.md):
     * a real service (STORE_DOMAIN_ADAPTER_NAMES; needs the three settings below), `simulated` (asks no DNS; needs
     * SIMULATIONS_ENABLED) or `disabled` (no store connects one). Unset: `simulated` with simulations on, else `disabled`.
     */
    STORE_DOMAINS_PROVIDER: optional(z.enum(STORE_DOMAIN_ADAPTER_NAMES)),
    /** A token that may edit the certificates of that one zone and nothing else. Never logged. */
    STORE_DOMAINS_PROVIDER_API_KEY: optional(z.string().min(20)),
    /** The id of the zone the stores domain is in, at the service. */
    STORE_DOMAINS_PROVIDER_ZONE: optional(z.string().regex(/^[a-f0-9]{32}$/)),
    /** The hostname merchants point their record at: `domains.<stores domain>`, which leads to the sites app. */
    STORE_DOMAINS_TARGET: optional(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/)),
    /** The API's address from outside, for gateways to send their messages to (https://api.<domain>). Unset: http://localhost:4000. */
    API_PUBLIC_URL: optional(z.url()),
    /** The social provider's API key. Required with a real provider. Never logged, never sent to a browser. */
    SOCIAL_PROVIDER_API_KEY: optional(z.string().min(20)),
    /**
     * Signs the social provider's webhooks (a post published or failed, an account disconnected). Required with a
     * real provider outside local. Unset: its webhook route refuses everything. Never logged.
     */
    SOCIAL_PROVIDER_WEBHOOK_SECRET: optional(z.string().min(24)),
    /** Where staff alerts are emailed (the daily AI cap, the provider balance). Unset: the admin banner only. */
    ALERT_EMAIL: optional(z.email()),
  })
  .superRefine((env, ctx) => {
    if (env.LANDING_REVALIDATE_URL && !env.LANDING_REVALIDATE_SECRET) {
      ctx.addIssue({ code: "custom", path: ["LANDING_REVALIDATE_SECRET"], message: "required with LANDING_REVALIDATE_URL" });
    }
    if (real(env.EMAIL_PROVIDER)) {
      for (const key of ["EMAIL_FROM", "EMAIL_PROVIDER_API_KEY"] as const) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `required with EMAIL_PROVIDER=${env.EMAIL_PROVIDER}` });
      }
    }
    // Nothing simulated runs unless simulations are switched on, and they never are in production.
    if (env.APP_ENV === "production" && env.SIGNUP_DEV_COUNTRY) {
      ctx.addIssue({ code: "custom", path: ["SIGNUP_DEV_COUNTRY"], message: "must be unset in production" });
    }
    if (env.APP_ENV === "production" && env.SIMULATIONS_ENABLED) {
      ctx.addIssue({ code: "custom", path: ["SIMULATIONS_ENABLED"], message: "must be off in production" });
    }
    for (const key of ["AI_TEXT_PROVIDER", "AI_ACCOUNT_PROVIDER", "AI_MEDIA_PROVIDER"] as const) {
      if (real(env[key]) && !env.AI_PROVIDER_API_KEY) ctx.addIssue({ code: "custom", path: ["AI_PROVIDER_API_KEY"], message: `required with ${key}=${env[key]}` });
    }
    if (real(env.PAYMENTS_PROVIDER) && !env.PAYMENTS_PROVIDER_API_KEY) ctx.addIssue({ code: "custom", path: ["PAYMENTS_PROVIDER_API_KEY"], message: `required with PAYMENTS_PROVIDER=${env.PAYMENTS_PROVIDER}` });
    if (real(env.SOCIAL_PROVIDER) && !env.SOCIAL_PROVIDER_API_KEY) ctx.addIssue({ code: "custom", path: ["SOCIAL_PROVIDER_API_KEY"], message: `required with SOCIAL_PROVIDER=${env.SOCIAL_PROVIDER}` });
    if (real(env.STORE_DOMAINS_PROVIDER)) {
      for (const key of ["STORE_DOMAINS_PROVIDER_API_KEY", "STORE_DOMAINS_PROVIDER_ZONE", "STORE_DOMAINS_TARGET"] as const) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `required with STORE_DOMAINS_PROVIDER=${env.STORE_DOMAINS_PROVIDER}` });
      }
    }
    if (env.STORE_PAYMENTS_PROVIDERS?.includes("simulated") && !(env.SIMULATIONS_ENABLED && env.STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED)) {
      ctx.addIssue({ code: "custom", path: ["STORE_PAYMENTS_PROVIDERS"], message: "simulated needs SIMULATIONS_ENABLED=true and STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED=true" });
    }
    for (const [key, own] of SIMULATION_SWITCHES) {
      if (env[key] !== "simulated") continue;
      if (!env.SIMULATIONS_ENABLED) ctx.addIssue({ code: "custom", path: [key], message: "simulated needs SIMULATIONS_ENABLED=true" });
      else if (!env[own]) ctx.addIssue({ code: "custom", path: [key], message: `simulated needs ${own}=true` });
    }
    if (!env.EMAIL_PROVIDER && !(env.SIMULATIONS_ENABLED && env.EMAIL_PROVIDER_SIMULATION_ENABLED)) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_PROVIDER"], message: "required unless SIMULATIONS_ENABLED=true and EMAIL_PROVIDER_SIMULATION_ENABLED=true" });
    }
    if (env.APP_ENV === "production" && env.EMAIL_PROVIDER && !real(env.EMAIL_PROVIDER)) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_PROVIDER"], message: "must be a real provider in production" });
    }
    if (env.APP_ENV === "local") return;
    if (env.STORAGE_PROVIDER !== "simulated" && !env.STORAGE_LOCAL_DIR) {
      ctx.addIssue({ code: "custom", path: ["STORAGE_LOCAL_DIR"], message: "required outside local" });
    }
    if (!env.CACHE_REDIS_URL) {
      ctx.addIssue({ code: "custom", path: ["CACHE_REDIS_URL"], message: "required outside local" });
    } else if (env.CACHE_REDIS_URL === env.REDIS_URL) {
      ctx.addIssue({ code: "custom", path: ["CACHE_REDIS_URL"], message: "must be a different Redis from REDIS_URL outside local" });
    }
    if (real(env.EMAIL_PROVIDER) && !env.EMAIL_WEBHOOK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_WEBHOOK_SECRET"], message: `required with EMAIL_PROVIDER=${env.EMAIL_PROVIDER} outside local` });
    }
    if ((real(env.SOCIAL_PROVIDER) || (!env.SOCIAL_PROVIDER && env.SOCIAL_PROVIDER_API_KEY)) && !env.SOCIAL_PROVIDER_WEBHOOK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["SOCIAL_PROVIDER_WEBHOOK_SECRET"], message: "required with a real SOCIAL_PROVIDER outside local" });
    }
    if (env.CORS_ORIGINS.length === 0) {
      ctx.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "required outside local" });
    }
    for (const origin of env.CORS_ORIGINS) {
      if (!origin.startsWith("https://")) {
        ctx.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "must be https:// outside local" });
      }
    }
    if (!env.DASHBOARD_URL.startsWith("https://")) {
      ctx.addIssue({ code: "custom", path: ["DASHBOARD_URL"], message: "must be https:// outside local" });
    }
    if (env.ADMIN_ORIGINS.length === 0) {
      ctx.addIssue({ code: "custom", path: ["ADMIN_ORIGINS"], message: "required outside local" });
    }
    for (const origin of env.ADMIN_ORIGINS) {
      if (!env.CORS_ORIGINS.includes(origin)) {
        ctx.addIssue({ code: "custom", path: ["ADMIN_ORIGINS"], message: "each must also be in CORS_ORIGINS" });
      }
    }
  })
  // Unset providers: the simulator when simulations are on; otherwise payments are disabled (email was required above).
  .transform((env) => {
    const payments = env.SIMULATIONS_ENABLED && env.PAYMENTS_PROVIDER_SIMULATION_ENABLED ? "simulated" : "disabled";
    const fallback = env.SIMULATIONS_ENABLED && env.AI_PROVIDER_SIMULATION_ENABLED ? "simulated" : "disabled";
    const social = env.SIMULATIONS_ENABLED && env.SOCIAL_PROVIDER_SIMULATION_ENABLED ? "simulated" : "disabled";
    return {
      ...env,
      CACHE_REDIS_URL: env.CACHE_REDIS_URL ?? env.REDIS_URL,
      EMAIL_PROVIDER: env.EMAIL_PROVIDER ?? "simulated",
      PAYMENTS_PROVIDER: env.PAYMENTS_PROVIDER ?? payments,
      AI_TEXT_PROVIDER: env.AI_TEXT_PROVIDER ?? (env.AI_PROVIDER_API_KEY ? TEXT_MODEL_DEFAULT_PROVIDER : fallback),
      AI_ACCOUNT_PROVIDER: env.AI_ACCOUNT_PROVIDER ?? (env.AI_PROVIDER_API_KEY ? AI_ACCOUNT_DEFAULT_PROVIDER : fallback),
      AI_MEDIA_PROVIDER: env.AI_MEDIA_PROVIDER ?? (env.AI_PROVIDER_API_KEY ? MEDIA_DEFAULT_PROVIDER : fallback),
      STORAGE_PROVIDER: env.STORAGE_PROVIDER ?? ("local" as const),
      SOCIAL_PROVIDER: env.SOCIAL_PROVIDER ?? (env.SOCIAL_PROVIDER_API_KEY ? SOCIAL_DEFAULT_PROVIDER : social),
      STORE_DOMAINS_PROVIDER: env.STORE_DOMAINS_PROVIDER ?? (env.SIMULATIONS_ENABLED && env.STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED ? ("simulated" as const) : ("disabled" as const)),
      STORAGE_LOCAL_DIR: env.STORAGE_LOCAL_DIR ?? ".storage",
      API_PUBLIC_URL: env.API_PUBLIC_URL ?? "http://localhost:4000",
      STORE_PAYMENTS_PROVIDERS: env.STORE_PAYMENTS_PROVIDERS ?? (env.SIMULATIONS_ENABLED && env.STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED ? (["simulated"] as const satisfies readonly (typeof STORE_GATEWAY_NAMES)[number][]) : []),
    };
  });

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule. Names the bad keys, never their values. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${problems.join("\n")}`);
}

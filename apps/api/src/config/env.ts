import { z } from "zod";
import { EMAIL_PROVIDER_NAMES } from "../infra/providers/email/email-provider.port";
import { TEXT_MODEL_ADAPTER_NAMES } from "../infra/providers/ai/text-model.port";
import { AI_ACCOUNT_ADAPTER_NAMES } from "../infra/providers/ai-account/ai-account.port";
import { PAYMENT_ADAPTER_NAMES } from "../infra/providers/payments/payment-provider.port";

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
export const envSchema = z
  .object({
    /** Behaviour depends on APP_ENV or explicit flags, never on NODE_ENV. */
    APP_ENV: z.enum(["local", "staging", "production"]),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
    DATABASE_URL: z.url(),
    REDIS_URL: z.url(),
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
    /** Proxy hops in front of the API (Caddy = 1). 0 locally. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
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
     * Who sends email: `simulated` (sends nothing; needs SIMULATIONS_ENABLED) or `resend`.
     * Unset: `simulated` with simulations on, else required. Production requires resend.
     */
    EMAIL_PROVIDER: optional(z.enum(EMAIL_PROVIDER_NAMES)),
    /** Sender, for example `Orvia <hello@mail.example.com>`, on a domain verified in Resend. Required with resend. */
    EMAIL_FROM: optional(z.string().min(3)),
    EMAIL_REPLY_TO: optional(z.email()),
    /** Required with resend. Never logged. */
    RESEND_API_KEY: optional(z.string().startsWith("re_")),
    /** Simulated email only: folder where each email is written as JSON, to open its links. */
    EMAIL_OUTBOX_DIR: optional(z.string()),
    /**
     * Signs the email provider's webhooks (bounces, complaints): Resend's webhook signing secret,
     * `whsec_…`. Required with resend outside local. Unset: POST /v1/webhooks/email refuses everything.
     * Never logged.
     */
    EMAIL_WEBHOOK_SECRET: optional(z.string().regex(/^whsec_[A-Za-z0-9+/=]{16,}$/, "must be whsec_ followed by base64")),
    /**
     * The adapter in each payment slot (docs/features/billing/subscriptions-and-payments.md):
     * `simulated` (takes no money; needs SIMULATIONS_ENABLED) or `disabled` (refuses to start payments).
     * Unset: `simulated` with simulations on, else `disabled`.
     */
    PAYMENTS_EGYPT_PROVIDER: optional(z.enum(PAYMENT_ADAPTER_NAMES)),
    PAYMENTS_GLOBAL_PROVIDER: optional(z.enum(PAYMENT_ADAPTER_NAMES)),
    /** Signs simulated payment events. Unset: POST /v1/payments/events/simulated refuses everything. Never logged. */
    PAYMENTS_SIMULATOR_SECRET: optional(z.string().min(32)),
    /**
     * The text model (docs/features/ai-and-chat.md): `ollama`, `simulated` (tests; needs
     * SIMULATIONS_ENABLED) or `disabled` (AI actions refused). Switching provider is this setting.
     * Unset: `simulated` with simulations on, else `disabled`.
     */
    AI_TEXT_PROVIDER: optional(z.enum(TEXT_MODEL_ADAPTER_NAMES)),
    /** Ollama's address; on the server, the internal network. */
    OLLAMA_URL: z.url().default("http://localhost:11434"),
    /** The installed model that answers (`ollama list`). */
    OLLAMA_MODEL: z.string().min(1).default("qwen3:4b"),
    /** The simulated model only: wait between pieces, so a stream can be watched and stopped. */
    AI_SIMULATOR_DELAY_MS: z.coerce.number().int().min(0).max(1000).default(0),
    /**
     * Whose prepaid balance is watched (docs/features/ai-and-chat.md, The gate): `runware`,
     * `simulated` (needs SIMULATIONS_ENABLED) or `disabled` (no paid provider in use).
     * Unset: `runware` when RUNWARE_API_KEY is set, else `simulated` with simulations on, else `disabled`.
     */
    AI_ACCOUNT_PROVIDER: optional(z.enum(AI_ACCOUNT_ADAPTER_NAMES)),
    /** Runware's API key. Required with AI_ACCOUNT_PROVIDER=runware. Never logged, never sent to a browser. */
    RUNWARE_API_KEY: optional(z.string().min(20)),
    /** Where staff alerts are emailed (the daily AI cap, the provider balance). Unset: the admin banner only. */
    ALERT_EMAIL: optional(z.email()),
  })
  .superRefine((env, ctx) => {
    if (env.LANDING_REVALIDATE_URL && !env.LANDING_REVALIDATE_SECRET) {
      ctx.addIssue({ code: "custom", path: ["LANDING_REVALIDATE_SECRET"], message: "required with LANDING_REVALIDATE_URL" });
    }
    if (env.EMAIL_PROVIDER === "resend") {
      for (const key of ["EMAIL_FROM", "RESEND_API_KEY"] as const) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: "required with EMAIL_PROVIDER=resend" });
      }
    }
    // Nothing simulated runs unless simulations are switched on, and they never are in production.
    if (env.APP_ENV === "production" && env.SIMULATIONS_ENABLED) {
      ctx.addIssue({ code: "custom", path: ["SIMULATIONS_ENABLED"], message: "must be off in production" });
    }
    if (env.AI_ACCOUNT_PROVIDER === "runware" && !env.RUNWARE_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["RUNWARE_API_KEY"], message: "required with AI_ACCOUNT_PROVIDER=runware" });
    }
    for (const key of ["EMAIL_PROVIDER", "PAYMENTS_EGYPT_PROVIDER", "PAYMENTS_GLOBAL_PROVIDER", "AI_TEXT_PROVIDER", "AI_ACCOUNT_PROVIDER"] as const) {
      if (env[key] === "simulated" && !env.SIMULATIONS_ENABLED) ctx.addIssue({ code: "custom", path: [key], message: "simulated needs SIMULATIONS_ENABLED=true" });
    }
    if (!env.EMAIL_PROVIDER && !env.SIMULATIONS_ENABLED) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_PROVIDER"], message: "required unless SIMULATIONS_ENABLED=true" });
    }
    if (env.APP_ENV === "production" && env.EMAIL_PROVIDER && env.EMAIL_PROVIDER !== "resend") {
      ctx.addIssue({ code: "custom", path: ["EMAIL_PROVIDER"], message: "must be resend in production" });
    }
    if (env.APP_ENV === "local") return;
    if (env.EMAIL_PROVIDER === "resend" && !env.EMAIL_WEBHOOK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_WEBHOOK_SECRET"], message: "required with EMAIL_PROVIDER=resend outside local" });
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
    const fallback = env.SIMULATIONS_ENABLED ? "simulated" : "disabled";
    return {
      ...env,
      EMAIL_PROVIDER: env.EMAIL_PROVIDER ?? "simulated",
      PAYMENTS_EGYPT_PROVIDER: env.PAYMENTS_EGYPT_PROVIDER ?? fallback,
      PAYMENTS_GLOBAL_PROVIDER: env.PAYMENTS_GLOBAL_PROVIDER ?? fallback,
      AI_TEXT_PROVIDER: env.AI_TEXT_PROVIDER ?? fallback,
      AI_ACCOUNT_PROVIDER: env.AI_ACCOUNT_PROVIDER ?? (env.RUNWARE_API_KEY ? "runware" : fallback),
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

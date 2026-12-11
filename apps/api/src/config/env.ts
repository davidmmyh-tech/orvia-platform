import { z } from "zod";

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
  })
  .superRefine((env, ctx) => {
    if (env.LANDING_REVALIDATE_URL && !env.LANDING_REVALIDATE_SECRET) {
      ctx.addIssue({ code: "custom", path: ["LANDING_REVALIDATE_SECRET"], message: "required with LANDING_REVALIDATE_URL" });
    }
    if (env.APP_ENV === "local") return;
    if (env.CORS_ORIGINS.length === 0) {
      ctx.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "required outside local" });
    }
    for (const origin of env.CORS_ORIGINS) {
      if (!origin.startsWith("https://")) {
        ctx.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "must be https:// outside local" });
      }
    }
    if (env.ADMIN_ORIGINS.length === 0) {
      ctx.addIssue({ code: "custom", path: ["ADMIN_ORIGINS"], message: "required outside local" });
    }
    for (const origin of env.ADMIN_ORIGINS) {
      if (!env.CORS_ORIGINS.includes(origin)) {
        ctx.addIssue({ code: "custom", path: ["ADMIN_ORIGINS"], message: "each must also be in CORS_ORIGINS" });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule. Names the bad keys, never their values. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${problems.join("\n")}`);
}

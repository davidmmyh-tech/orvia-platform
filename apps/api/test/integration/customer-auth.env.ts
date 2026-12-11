/**
 * Imported first by customer-auth.int-spec.ts: the app reads its config when its modules are
 * imported, so these must be set before. Different client IPs come through X-Forwarded-For
 * (the per-IP block), and real log lines are written so the spec can check them for leaks.
 */
export const savedEnv = { TRUST_PROXY: process.env.TRUST_PROXY, LOG_LEVEL: process.env.LOG_LEVEL };
process.env.TRUST_PROXY = "1";
process.env.LOG_LEVEL = "info";

// Imported first by openapi.ts, so config validation sees these defaults. No service is contacted.
process.env.APP_ENV ??= "local";
process.env.LOG_LEVEL = "silent";
process.env.DATABASE_URL ??= "postgresql://openapi:openapi@localhost:5432/openapi";
process.env.REDIS_URL ??= "redis://localhost:6379";
process.env.TELEMETRY_OTLP_ENDPOINT = "";
// The simulators, so a machine with no .env (CI) validates too; nothing is sent anywhere.
process.env.SIMULATIONS_ENABLED ??= "true";
for (const capability of ["EMAIL", "PAYMENTS", "AI", "SOCIAL"]) process.env[`${capability}_PROVIDER_SIMULATION_ENABLED`] ??= "true";
process.env.EMAIL_PROVIDER ??= "simulated";
process.env.AI_TEXT_PROVIDER ??= "simulated";
process.env.AI_ACCOUNT_PROVIDER ??= "simulated";
process.env.AI_MEDIA_PROVIDER ??= "simulated";
process.env.SOCIAL_PROVIDER ??= "simulated";
process.env.STORAGE_PROVIDER ??= "local";

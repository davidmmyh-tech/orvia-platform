// Imported first by openapi.ts, so config validation sees these defaults. No service is contacted.
process.env.APP_ENV ??= "local";
process.env.LOG_LEVEL = "silent";
process.env.DATABASE_URL ??= "postgresql://openapi:openapi@localhost:5432/openapi";
process.env.REDIS_URL ??= "redis://localhost:6379";
process.env.TELEMETRY_OTLP_ENDPOINT = "";

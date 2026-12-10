// Set in code, not in the script, so it works on Windows (SETUP.md step 3).
process.env.LOG_LEVEL ??= "silent";
process.env.NODE_ENV ??= "test";
process.env.APP_ENV ??= "local";
process.env.DATABASE_URL ??= "postgresql://orvia:orvia@localhost:5432/orvia_test";
process.env.REDIS_URL ??= "redis://localhost:6379/1";

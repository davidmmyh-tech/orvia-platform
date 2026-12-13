// Set in code, not in the script, so it works on Windows (SETUP.md step 3).
process.env.LOG_LEVEL ??= "silent";
process.env.NODE_ENV ??= "test";
process.env.APP_ENV ??= "local";
// Tests run on the simulators (email, payments); nothing else switches them on.
process.env.SIMULATIONS_ENABLED ??= "true";
// AI replies come from the simulator, never a real model (ai-and-chat.md).
process.env.AI_TEXT_PROVIDER ??= "simulated";
process.env.DATABASE_URL ??= "postgresql://orvia:orvia@localhost:5432/orvia_test";
process.env.REDIS_URL ??= "redis://localhost:6379/1";
// The admin app's origin; /v1/admin/* refuses others (test/integration/isolation.int-spec.ts).
process.env.ADMIN_ORIGINS ??= "http://admin.test";
// The dashboard; customer routes refuse other origins, and email links point here.
process.env.DASHBOARD_URL ??= "http://dashboard.test";
// Signs simulated email webhooks (admin-views-bounces-and-recovery.int-spec.ts). Fake.
// Signs simulated payment events (subscriptions-and-payments.int-spec.ts). Fake.
process.env.PAYMENTS_SIMULATOR_SECRET ??= "test-payments-simulator-secret-not-real";
process.env.EMAIL_WEBHOOK_SECRET ??= "whsec_dGVzdC13ZWJob29rLXNlY3JldC1ub3QtcmVhbA==";

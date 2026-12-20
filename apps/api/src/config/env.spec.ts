import { validateEnv } from "./env";
import { SOCIAL_DEFAULT_PROVIDER } from "@/infra/providers/social/social.port";

/** A local install as .env.example sets it up: simulators on. */
const base = {
  APP_ENV: "local",
  DATABASE_URL: "postgresql://orvia:orvia@localhost:5432/orvia",
  REDIS_URL: "redis://localhost:6379",
  SIMULATIONS_ENABLED: "true",
  EMAIL_PROVIDER_SIMULATION_ENABLED: "true",
  PAYMENTS_PROVIDER_SIMULATION_ENABLED: "true",
  AI_PROVIDER_SIMULATION_ENABLED: "true",
};
/** Production: simulations off (their default), so payment slots default to disabled. */
const noSimulations = { SIMULATIONS_ENABLED: undefined };
const resend = {
  EMAIL_PROVIDER: "resend",
  EMAIL_FROM: "Test <test@example.test>",
  EMAIL_PROVIDER_API_KEY: "re_test_key",
  EMAIL_WEBHOOK_SECRET: "whsec_dGVzdC13ZWJob29rLXNlY3JldA==",
};
/** Outside local the cache has its own Redis, and files have their folder. */
const stores = { CACHE_REDIS_URL: "redis://redis-cache:6379", STORAGE_LOCAL_DIR: "/data/storage" };
/** Outside local the dashboard address must be https. */
const dashboard = { DASHBOARD_URL: "https://app.example.com" };
const origins = {
  CORS_ORIGINS: "https://app.example.com",
  ADMIN_ORIGINS: "https://app.example.com",
};

describe("validateEnv", () => {
  it("requires the webhook secret with resend outside local, in Resend's shape", () => {
    const prod = {
      ...base,
      ...resend, ...stores,
      ...noSimulations,
      ...dashboard,
      ...origins,
      APP_ENV: "production",
    };
    expect(() => validateEnv({ ...prod, EMAIL_WEBHOOK_SECRET: "" })).toThrow(
      /EMAIL_WEBHOOK_SECRET: required/,
    );
    expect(() => validateEnv({ ...prod, EMAIL_WEBHOOK_SECRET: "not-a-secret" })).toThrow(
      /EMAIL_WEBHOOK_SECRET/,
    );
    expect(validateEnv(prod).EMAIL_WEBHOOK_SECRET).toBe(resend.EMAIL_WEBHOOK_SECRET);
  });

  it("accepts a minimal local config and applies defaults", () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.SWAGGER_ENABLED).toBe(false);
    expect(env.CORS_ORIGINS).toEqual([]);
  });

  it("names the missing key without echoing values", () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it("requires https CORS origins outside local", () => {
    expect(() =>
      validateEnv({ ...base, APP_ENV: "production", CORS_ORIGINS: "http://app.example.com" }),
    ).toThrow(/CORS_ORIGINS: must be https/);
    const prod = {
      ...base,
      ...resend, ...stores,
      ...noSimulations,
      ...dashboard,
      ...origins,
      APP_ENV: "production",
    };
    expect(validateEnv(prod).CORS_ORIGINS).toEqual(["https://app.example.com"]);
  });

  it("requires ADMIN_ORIGINS outside local, each also in CORS_ORIGINS", () => {
    const prod = {
      ...base,
      ...resend, ...stores,
      ...noSimulations,
      ...dashboard,
      APP_ENV: "production",
      CORS_ORIGINS: "https://app.example.com,https://admin.example.com",
    };
    expect(() => validateEnv(prod)).toThrow(/ADMIN_ORIGINS: required outside local/);
    expect(() => validateEnv({ ...prod, ADMIN_ORIGINS: "https://other.example.com" })).toThrow(
      /ADMIN_ORIGINS: each must also be in CORS_ORIGINS/,
    );
    expect(
      validateEnv({ ...prod, ADMIN_ORIGINS: "https://admin.example.com" }).ADMIN_ORIGINS,
    ).toEqual(["https://admin.example.com"]);
  });

  it("uses the simulators by default while simulations are on, empty values meaning unset", () => {
    const env = validateEnv({ ...base, EMAIL_FROM: "", EMAIL_PROVIDER_API_KEY: "" });
    expect(env).toMatchObject({
      SIMULATIONS_ENABLED: true,
      EMAIL_PROVIDER: "simulated",
      PAYMENTS_PROVIDER: "simulated",
    });
    expect(env.EMAIL_PROVIDER_API_KEY).toBeUndefined();
  });

  it("runs no simulator while simulations are off: payments disabled, email required, simulated refused", () => {
    const off = { ...base, SIMULATIONS_ENABLED: "false" };
    expect(() => validateEnv(off)).toThrow(
      /EMAIL_PROVIDER: required unless SIMULATIONS_ENABLED=true/,
    );
    expect(validateEnv({ ...off, ...resend })).toMatchObject({
      SIMULATIONS_ENABLED: false,
      PAYMENTS_PROVIDER: "disabled",
    });
    expect(() =>
      validateEnv({ ...off, EMAIL_PROVIDER: "simulated", PAYMENTS_PROVIDER: "simulated" }),
    ).toThrow(
      /EMAIL_PROVIDER: simulated needs SIMULATIONS_ENABLED=true[\s\S]*PAYMENTS_PROVIDER: simulated needs SIMULATIONS_ENABLED=true/,
    );
    // Off is the default: a config that never mentions the switch simulates nothing.
  });

  it("runs a simulator only with both switches: the one for all, and the capability's own", () => {
    const only = { ...base, EMAIL_PROVIDER_SIMULATION_ENABLED: "true", PAYMENTS_PROVIDER_SIMULATION_ENABLED: "false", AI_PROVIDER_SIMULATION_ENABLED: "false" };
    expect(validateEnv(only)).toMatchObject({ EMAIL_PROVIDER: "simulated", PAYMENTS_PROVIDER: "disabled", AI_TEXT_PROVIDER: "disabled", AI_ACCOUNT_PROVIDER: "disabled", AI_MEDIA_PROVIDER: "disabled" });
    expect(() => validateEnv({ ...only, AI_TEXT_PROVIDER: "simulated" })).toThrow(/AI_TEXT_PROVIDER: simulated needs AI_PROVIDER_SIMULATION_ENABLED=true/);
    expect(() => validateEnv({ ...only, AI_MEDIA_PROVIDER: "simulated" })).toThrow(/AI_MEDIA_PROVIDER: simulated needs AI_PROVIDER_SIMULATION_ENABLED=true/);
    expect(() => validateEnv({ ...only, AI_MEDIA_PROVIDER: "runware" })).toThrow(/AI_PROVIDER_API_KEY: required with AI_MEDIA_PROVIDER=runware/);
    expect(() => validateEnv({ ...only, PAYMENTS_PROVIDER: "simulated" })).toThrow(/PAYMENTS_PROVIDER: simulated needs PAYMENTS_PROVIDER_SIMULATION_ENABLED=true/);
    expect(() => validateEnv({ ...base, EMAIL_PROVIDER_SIMULATION_ENABLED: "false" })).toThrow(/EMAIL_PROVIDER: required unless/);
  });

  it("requires the sender and API key with resend", () => {
    expect(() => validateEnv({ ...base, EMAIL_PROVIDER: "resend" })).toThrow(
      /EMAIL_FROM: required[\s\S]*EMAIL_PROVIDER_API_KEY: required/,
    );
    const env = validateEnv({
      ...base,
      EMAIL_PROVIDER: "resend",
      EMAIL_FROM: "Test <a@example.test>",
      EMAIL_PROVIDER_API_KEY: "re_test_key",
    });
    expect(env.EMAIL_PROVIDER).toBe("resend");
  });

  it("refuses simulations in production, and so every simulator", () => {
    const prod = { ...base, ...resend, ...stores, ...dashboard, ...origins, APP_ENV: "production" };
    expect(() => validateEnv(prod)).toThrow(/SIMULATIONS_ENABLED: must be off in production/);
    expect(() =>
      validateEnv({ ...prod, ...noSimulations, PAYMENTS_PROVIDER: "simulated" }),
    ).toThrow(/PAYMENTS_PROVIDER: simulated needs SIMULATIONS_ENABLED=true/);
    expect(validateEnv({ ...prod, ...noSimulations })).toMatchObject({
      SIMULATIONS_ENABLED: false,
      PAYMENTS_PROVIDER: "disabled",
    });
  });

  it("refuses a stand-in sign-up country in production", () => {
    const prod = { ...base, ...resend, ...stores, ...dashboard, ...origins, ...noSimulations, APP_ENV: "production" };
    expect(() => validateEnv({ ...prod, SIGNUP_DEV_COUNTRY: "EG" })).toThrow(/SIGNUP_DEV_COUNTRY: must be unset in production/);
    expect(validateEnv({ ...prod, SIGNUP_DEV_COUNTRY: "" }).SIGNUP_DEV_COUNTRY).toBeUndefined();
    expect(() => validateEnv({ ...base, SIGNUP_DEV_COUNTRY: "Egypt" })).toThrow(/SIGNUP_DEV_COUNTRY/);
  });

  it("refuses simulated email in production", () => {
    const prod = { ...base, ...noSimulations, ...origins, APP_ENV: "production" };
    expect(() => validateEnv(prod)).toThrow(
      /EMAIL_PROVIDER: required unless SIMULATIONS_ENABLED=true/,
    );
    expect(() => validateEnv({ ...prod, EMAIL_PROVIDER: "simulated" })).toThrow(
      /EMAIL_PROVIDER: simulated needs SIMULATIONS_ENABLED=true/,
    );
  });

  it("reads SWAGGER_ENABLED as a boolean string", () => {
    expect(validateEnv({ ...base, SWAGGER_ENABLED: "true" }).SWAGGER_ENABLED).toBe(true);
  });
});

describe("SETUP_TOKEN", () => {
  it("is unset when empty, as copied from .env.example", () => {
    expect(validateEnv({ ...base, SETUP_TOKEN: "" }).SETUP_TOKEN).toBeUndefined();
  });

  it("refuses a short token without echoing it", () => {
    expect(() => validateEnv({ ...base, SETUP_TOKEN: "short-secret" })).toThrow(/SETUP_TOKEN/);
    expect(() => validateEnv({ ...base, SETUP_TOKEN: "short-secret" })).not.toThrow(/short-secret/);
  });

  it("accepts 32 characters or more", () => {
    const token = "x".repeat(32);
    expect(validateEnv({ ...base, SETUP_TOKEN: token }).SETUP_TOKEN).toBe(token);
  });
});

describe("DASHBOARD_URL", () => {
  it("defaults to the local dashboard", () => {
    expect(validateEnv(base).DASHBOARD_URL).toBe("http://localhost:5173");
  });

  it("must be https outside local", () => {
    const prod = { ...base, ...resend, ...stores, ...noSimulations, ...origins, APP_ENV: "production" };
    expect(() => validateEnv({ ...prod, DASHBOARD_URL: "http://app.example.com" })).toThrow(
      /DASHBOARD_URL: must be https/,
    );
    expect(validateEnv({ ...prod, ...dashboard }).DASHBOARD_URL).toBe("https://app.example.com");
  });
});

describe("file storage", () => {
  const prod = { ...base, ...resend, ...stores, ...noSimulations, ...dashboard, ...origins, APP_ENV: "production" };

  it("is a local folder by default, .storage on a developer's machine", () => {
    expect(validateEnv(base)).toMatchObject({ STORAGE_PROVIDER: "local", STORAGE_LOCAL_DIR: ".storage" });
    expect(validateEnv({ ...base, STORAGE_PROVIDER: "", STORAGE_LOCAL_DIR: "files" })).toMatchObject({ STORAGE_PROVIDER: "local", STORAGE_LOCAL_DIR: "files" });
  });

  it("needs its folder outside local", () => {
    expect(() => validateEnv({ ...prod, STORAGE_LOCAL_DIR: "" })).toThrow(/STORAGE_LOCAL_DIR: required outside local/);
    expect(validateEnv(prod)).toMatchObject({ STORAGE_PROVIDER: "local", STORAGE_LOCAL_DIR: "/data/storage" });
  });

  it("is simulated only with both switches, and never in production", () => {
    expect(validateEnv({ ...base, STORAGE_PROVIDER: "simulated", STORAGE_PROVIDER_SIMULATION_ENABLED: "true" }).STORAGE_PROVIDER).toBe("simulated");
    expect(() => validateEnv({ ...base, STORAGE_PROVIDER: "simulated" })).toThrow(/STORAGE_PROVIDER: simulated needs STORAGE_PROVIDER_SIMULATION_ENABLED=true/);
    expect(() => validateEnv({ ...base, SIMULATIONS_ENABLED: "false", STORAGE_PROVIDER: "simulated", STORAGE_PROVIDER_SIMULATION_ENABLED: "true" })).toThrow(/STORAGE_PROVIDER: simulated needs SIMULATIONS_ENABLED=true/);
    expect(() => validateEnv({ ...prod, STORAGE_PROVIDER: "simulated", STORAGE_PROVIDER_SIMULATION_ENABLED: "true" })).toThrow(/STORAGE_PROVIDER/);
  });
});

describe("SOCIAL_PROVIDER", () => {
  const prod = { ...base, ...resend, ...stores, ...noSimulations, ...dashboard, ...origins, APP_ENV: "production" };
  const key = "sk_test_social_key_not_real_0001";
  const secret = "whsec_dGVzdC1zb2NpYWwtc2VjcmV0LW5vdC1yZWFs";

  it("is off unless its simulator is switched on or a key is set", () => {
    expect(validateEnv(base).SOCIAL_PROVIDER).toBe("disabled");
    expect(validateEnv({ ...base, SOCIAL_PROVIDER_SIMULATION_ENABLED: "true" }).SOCIAL_PROVIDER).toBe("simulated");
    expect(validateEnv({ ...base, SOCIAL_PROVIDER_API_KEY: key }).SOCIAL_PROVIDER).toBe(SOCIAL_DEFAULT_PROVIDER);
    expect(validateEnv(prod).SOCIAL_PROVIDER).toBe("disabled");
  });

  it("is simulated only with both switches", () => {
    expect(() => validateEnv({ ...base, SOCIAL_PROVIDER: "simulated" })).toThrow(/SOCIAL_PROVIDER: simulated needs SOCIAL_PROVIDER_SIMULATION_ENABLED=true/);
    expect(() => validateEnv({ ...base, SIMULATIONS_ENABLED: "false", SOCIAL_PROVIDER: "simulated", SOCIAL_PROVIDER_SIMULATION_ENABLED: "true" })).toThrow(/SOCIAL_PROVIDER: simulated needs SIMULATIONS_ENABLED=true/);
  });

  it("a real one needs its key, and its webhook secret outside local", () => {
    expect(() => validateEnv({ ...base, SOCIAL_PROVIDER: SOCIAL_DEFAULT_PROVIDER })).toThrow(/SOCIAL_PROVIDER_API_KEY: required/);
    expect(validateEnv({ ...base, SOCIAL_PROVIDER: SOCIAL_DEFAULT_PROVIDER, SOCIAL_PROVIDER_API_KEY: key }).SOCIAL_PROVIDER).toBe(SOCIAL_DEFAULT_PROVIDER);
    expect(() => validateEnv({ ...prod, SOCIAL_PROVIDER_API_KEY: key })).toThrow(/SOCIAL_PROVIDER_WEBHOOK_SECRET: required/);
    expect(validateEnv({ ...prod, SOCIAL_PROVIDER_API_KEY: key, SOCIAL_PROVIDER_WEBHOOK_SECRET: secret }).SOCIAL_PROVIDER).toBe(SOCIAL_DEFAULT_PROVIDER);
  });
});

describe("CACHE_REDIS_URL", () => {
  const prod = { ...base, ...resend, ...stores, ...noSimulations, ...dashboard, ...origins, APP_ENV: "production" };

  it("falls back to REDIS_URL locally", () => {
    expect(validateEnv(base).CACHE_REDIS_URL).toBe(base.REDIS_URL);
    expect(validateEnv({ ...base, CACHE_REDIS_URL: "" }).CACHE_REDIS_URL).toBe(base.REDIS_URL);
  });

  it("is required outside local, and must be another Redis", () => {
    expect(() => validateEnv({ ...prod, CACHE_REDIS_URL: "" })).toThrow(/CACHE_REDIS_URL: required outside local/);
    expect(() => validateEnv({ ...prod, CACHE_REDIS_URL: base.REDIS_URL })).toThrow(/CACHE_REDIS_URL: must be a different Redis/);
    expect(validateEnv({ ...prod, CACHE_REDIS_URL: "redis://redis-cache:6379" }).CACHE_REDIS_URL).toBe("redis://redis-cache:6379");
  });
});

describe("database pool and telemetry", () => {
  it("has defaults, and telemetry is off unless an endpoint is set", () => {
    const env = validateEnv({ ...base, TELEMETRY_OTLP_ENDPOINT: "" });
    expect(env.DATABASE_POOL_MAX).toBe(10);
    expect(env.DATABASE_STATEMENT_TIMEOUT_MS).toBe(30_000);
    expect(env.TELEMETRY_OTLP_ENDPOINT).toBeUndefined();
    expect(env.TELEMETRY_SAMPLE_RATIO).toBe(1);
  });

  it("refuses a pool of 0 and a sample ratio above 1", () => {
    expect(() => validateEnv({ ...base, DATABASE_POOL_MAX: "0" })).toThrow(/DATABASE_POOL_MAX/);
    expect(() => validateEnv({ ...base, TELEMETRY_SAMPLE_RATIO: "2" })).toThrow(/TELEMETRY_SAMPLE_RATIO/);
  });
});

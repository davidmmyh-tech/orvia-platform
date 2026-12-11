import { validateEnv } from "./env";

const base = {
  APP_ENV: "local",
  DATABASE_URL: "postgresql://orvia:orvia@localhost:5432/orvia",
  REDIS_URL: "redis://localhost:6379",
};

describe("validateEnv", () => {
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
    expect(() => validateEnv({ ...base, APP_ENV: "production", CORS_ORIGINS: "http://app.example.com" })).toThrow(
      /CORS_ORIGINS: must be https/,
    );
    const prod = { ...base, APP_ENV: "production", CORS_ORIGINS: "https://app.example.com", ADMIN_ORIGINS: "https://app.example.com" };
    expect(validateEnv(prod).CORS_ORIGINS).toEqual(["https://app.example.com"]);
  });

  it("requires ADMIN_ORIGINS outside local, each also in CORS_ORIGINS", () => {
    const prod = { ...base, APP_ENV: "production", CORS_ORIGINS: "https://app.example.com,https://admin.example.com" };
    expect(() => validateEnv(prod)).toThrow(/ADMIN_ORIGINS: required outside local/);
    expect(() => validateEnv({ ...prod, ADMIN_ORIGINS: "https://other.example.com" })).toThrow(/ADMIN_ORIGINS: each must also be in CORS_ORIGINS/);
    expect(validateEnv({ ...prod, ADMIN_ORIGINS: "https://admin.example.com" }).ADMIN_ORIGINS).toEqual(["https://admin.example.com"]);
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

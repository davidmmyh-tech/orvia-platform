import { validateEnv } from "./env";

/** The test setup (apps/api/test/setup-env.ts) keeps every test away from real providers. */
describe("tests never reach a real provider", () => {
  it("runs every provider on its simulator, with no real key", () => {
    const env = validateEnv(process.env);
    expect(env).toMatchObject({ EMAIL_PROVIDER: "simulated", PAYMENTS_EGYPT_PROVIDER: "simulated", PAYMENTS_GLOBAL_PROVIDER: "simulated", AI_TEXT_PROVIDER: "simulated", AI_ACCOUNT_PROVIDER: "simulated", AI_MEDIA_PROVIDER: "simulated" });
    expect(env.AI_PROVIDER_API_KEY).toBeUndefined();
    expect(env.EMAIL_PROVIDER_API_KEY).toBeUndefined();
  });

  it("refuses a call to an outside host", () => {
    expect(() => fetch("https://api.example.com/v1")).toThrow(/must not call an outside service \(api\.example\.com\)/);
  });
});

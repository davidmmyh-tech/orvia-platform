import { recordingLog } from "./contract/recording-log";
import { createEmailProvider } from "./email/email-provider.registry";
import { createPaymentSlots } from "./payments/payment-provider.registry";

describe("the general simulation delay", () => {
  it("makes every simulated call wait, and is no wait at 0", async () => {
    const email = (callDelayMs: number) => createEmailProvider({ SIMULATIONS_ENABLED: true, EMAIL_PROVIDER_SIMULATION_ENABLED: true, EMAIL_PROVIDER: "simulated", SIMULATIONS_DELAY_MS: callDelayMs }, recordingLog());
    const send = async (callDelayMs: number) => {
      const started = Date.now();
      await email(callDelayMs).send({ to: "a@example.test", subject: "s", html: "<p>h</p>", text: "t", idempotencyKey: "delay-" + callDelayMs, template: "test" });
      return Date.now() - started;
    };
    expect(await send(60)).toBeGreaterThanOrEqual(55);
    expect(await send(0)).toBeLessThan(40);
  });
});

describe("simulators need SIMULATIONS_ENABLED", () => {
  it("refuses to build the email simulator while simulations are off", () => {
    expect(() =>
      createEmailProvider(
        { SIMULATIONS_ENABLED: false, EMAIL_PROVIDER_SIMULATION_ENABLED: true, EMAIL_PROVIDER: "simulated" },
        recordingLog(),
      ),
    ).toThrow(/email simulator needs SIMULATIONS_ENABLED=true/);
    expect(
      createEmailProvider(
        { SIMULATIONS_ENABLED: true, EMAIL_PROVIDER_SIMULATION_ENABLED: true, EMAIL_PROVIDER: "simulated" },
        recordingLog(),
      ).name,
    ).toBe("simulated");
  });

  it("refuses a simulator whose own switch is off, even with simulations on", () => {
    expect(() => createEmailProvider({ SIMULATIONS_ENABLED: true, EMAIL_PROVIDER_SIMULATION_ENABLED: false, EMAIL_PROVIDER: "simulated" }, recordingLog())).toThrow(/email simulator needs EMAIL_PROVIDER_SIMULATION_ENABLED=true/);
    expect(() =>
      createPaymentSlots({ SIMULATIONS_ENABLED: true, PAYMENTS_PROVIDER_SIMULATION_ENABLED: false, PAYMENTS_EGYPT_PROVIDER: "simulated", PAYMENTS_GLOBAL_PROVIDER: "disabled" }, recordingLog()),
    ).toThrow(/payments simulator needs PAYMENTS_PROVIDER_SIMULATION_ENABLED=true/);
  });

  it("refuses to build a payments simulator while simulations are off; disabled slots need nothing", () => {
    expect(() =>
      createPaymentSlots(
        {
          SIMULATIONS_ENABLED: false, PAYMENTS_PROVIDER_SIMULATION_ENABLED: true,
          PAYMENTS_EGYPT_PROVIDER: "simulated",
          PAYMENTS_GLOBAL_PROVIDER: "disabled",
        },
        recordingLog(),
      ),
    ).toThrow(/payments simulator needs SIMULATIONS_ENABLED=true/);
    const slots = createPaymentSlots(
      {
        SIMULATIONS_ENABLED: false, PAYMENTS_PROVIDER_SIMULATION_ENABLED: true,
        PAYMENTS_EGYPT_PROVIDER: "disabled",
        PAYMENTS_GLOBAL_PROVIDER: "disabled",
      },
      recordingLog(),
    );
    expect(slots.forSlot("egypt")).toBeNull();
    expect(slots.byName("simulated")).toBeNull();
  });
});

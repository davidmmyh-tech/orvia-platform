import { recordingLog } from "./contract/recording-log";
import { createEmailProvider } from "./email/email-provider.registry";
import { createPaymentSlots } from "./payments/payment-provider.registry";

describe("simulators need SIMULATIONS_ENABLED", () => {
  it("refuses to build the email simulator while simulations are off", () => {
    expect(() =>
      createEmailProvider(
        { SIMULATIONS_ENABLED: false, EMAIL_PROVIDER: "simulated" },
        recordingLog(),
      ),
    ).toThrow(/email simulator needs SIMULATIONS_ENABLED=true/);
    expect(
      createEmailProvider(
        { SIMULATIONS_ENABLED: true, EMAIL_PROVIDER: "simulated" },
        recordingLog(),
      ).name,
    ).toBe("simulated");
  });

  it("refuses to build a payments simulator while simulations are off; disabled slots need nothing", () => {
    expect(() =>
      createPaymentSlots(
        {
          SIMULATIONS_ENABLED: false,
          PAYMENTS_EGYPT_PROVIDER: "simulated",
          PAYMENTS_GLOBAL_PROVIDER: "disabled",
        },
        recordingLog(),
      ),
    ).toThrow(/payments simulator needs SIMULATIONS_ENABLED=true/);
    const slots = createPaymentSlots(
      {
        SIMULATIONS_ENABLED: false,
        PAYMENTS_EGYPT_PROVIDER: "disabled",
        PAYMENTS_GLOBAL_PROVIDER: "disabled",
      },
      recordingLog(),
    );
    expect(slots.forSlot("egypt")).toBeNull();
    expect(slots.byName("simulated")).toBeNull();
  });
});

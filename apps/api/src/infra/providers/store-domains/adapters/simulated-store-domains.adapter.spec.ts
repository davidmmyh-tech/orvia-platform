import { recordingLog } from "../../contract/recording-log";
import { describeStoreDomainContract } from "../contract/store-domains.contract";
import { createStoreDomains } from "../store-domains.registry";
import { SimulatedStoreDomains } from "./simulated-store-domains.adapter";

describeStoreDomainContract("simulated", (log) => {
  const provider = new SimulatedStoreDomains({ log });
  return {
    provider,
    prove: (name, _value, there) => provider.willProve(name, there),
    point: (hostname, here) => provider.willBe(hostname, here ? "securing" : "waiting"),
    secure: (hostname) => provider.willBe(hostname, "live"),
  };
});

describe("SimulatedStoreDomains", () => {
  const off = { STORE_DOMAINS_PROVIDER_API_KEY: undefined, STORE_DOMAINS_PROVIDER_ZONE: undefined, STORE_DOMAINS_TARGET: undefined };

  it("reads its answer from the name, so two processes agree", async () => {
    const provider = new SimulatedStoreDomains({ log: recordingLog() });
    expect(await provider.state("www.example.com")).toBe("live");
    expect(await provider.state("unpointed.example.com")).toBe("waiting");
    expect(await provider.state("securing.example.com")).toBe("securing");
    expect(await provider.hasProof("_orvistra.unproved-1.example")).toBe(false);
    await expect(provider.connect("refused.example.com")).rejects.toMatchObject({ name: "ProviderRejected" });
    await expect(provider.state("away.example.com")).rejects.toMatchObject({ name: "ProviderUnavailable" });
  });

  it("is built only with both switches on, and is absent when disabled", () => {
    const config = { ...off, STORE_DOMAINS_PROVIDER: "simulated" as const };
    expect(() => createStoreDomains({ ...config, SIMULATIONS_ENABLED: false, STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: true }, recordingLog())).toThrow(/SIMULATIONS_ENABLED/);
    expect(() => createStoreDomains({ ...config, SIMULATIONS_ENABLED: true, STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: false }, recordingLog())).toThrow(/STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED/);
    expect(createStoreDomains({ ...config, SIMULATIONS_ENABLED: true, STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: true }, recordingLog())?.simulated).toBe(true);
    expect(createStoreDomains({ ...off, STORE_DOMAINS_PROVIDER: "disabled", SIMULATIONS_ENABLED: false, STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: false }, recordingLog())).toBeNull();
  });
});

import type { ProviderLog } from "../../call-provider";
import { ProviderRejected, ProviderUnavailable } from "../../provider-error";
import type { AiAccountProvider } from "../ai-account.port";
import { ProviderEvent } from "../../providers.events";
import { recordingLog } from "../../contract/recording-log";

/** What the adapter's backend should do on the next reads. */
export type AiAccountScenario = { balanceUsd: number } | { day: string; spendUsd: Record<string, number> } | "badKey" | "down";

/** Builds the adapter under test, over a backend (the simulator, or a fake vendor API) set to the scenario. */
export type AiAccountContractSetup = (log: ProviderLog, scenario: AiAccountScenario) => AiAccountProvider;

/** One suite every AI account adapter passes (plans/04, "Every adapter passes the same contract tests"). */
export function describeAiAccountContract(name: string, setup: AiAccountContractSetup): void {
  describe(`${name}: AI account contract`, () => {
    it("reads the balance in whole micro-dollars", async () => {
      expect(await setup(recordingLog(), { balanceUsd: 12.345678 }).balance()).toEqual({ balanceMicroUsd: 12_345_678 });
      expect(await setup(recordingLog(), { balanceUsd: 0 }).balance()).toEqual({ balanceMicroUsd: 0 });
    });

    it("reads a balance below zero as it is", async () => {
      expect((await setup(recordingLog(), { balanceUsd: -1.5 }).balance()).balanceMicroUsd).toBe(-1_500_000);
    });

    it("a refused key is ProviderRejected, tried once", async () => {
      const log = recordingLog();
      await expect(setup(log, "badKey").balance()).rejects.toBeInstanceOf(ProviderRejected);
      expect(log.lines.filter((line) => line.fields.event === ProviderEvent.callRetrying)).toHaveLength(0);
    });

    it("a provider that is down is ProviderUnavailable, after retries", async () => {
      const log = recordingLog();
      await expect(setup(log, "down").balance()).rejects.toBeInstanceOf(ProviderUnavailable);
      expect(log.lines.filter((line) => line.fields.event === ProviderEvent.callRetrying).length).toBeGreaterThan(0);
    });

    it("reads what was billed on a day by model, in whole micro-dollars, leaving out models with nothing billed", async () => {
      const provider = setup(recordingLog(), { day: "2026-01-05", spendUsd: { "test:model@1": 1.234567, "test:model@2": 0.5, "test:model@3": 0 } });
      const spend = await provider.spend("2026-01-05");
      expect([...spend].sort((a, b) => a.model.localeCompare(b.model))).toEqual([
        { model: "test:model@1", costMicroUsd: 1_234_567 },
        { model: "test:model@2", costMicroUsd: 500_000 },
      ]);
    });

    it("reading what was billed fails as the balance does", async () => {
      await expect(setup(recordingLog(), "badKey").spend("2026-01-05")).rejects.toBeInstanceOf(ProviderRejected);
      await expect(setup(recordingLog(), "down").spend("2026-01-05")).rejects.toBeInstanceOf(ProviderUnavailable);
    });

    it("logs the call with its provider and operation, and nothing else of the answer", async () => {
      const log = recordingLog();
      await setup(log, { balanceUsd: 5 }).balance();
      expect(log.lines).toHaveLength(1);
      expect(log.lines[0]?.fields).toMatchObject({ provider: name, operation: "ai.account.balance", event: ProviderEvent.callSucceeded });
    });
  });
}

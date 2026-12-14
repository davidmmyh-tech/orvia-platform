import { simulatedWait } from "../../simulations";
import { callProvider, type ProviderLog } from "../../call-provider";
import { type AiAccountBalance, AiAccountOperation, type AiAccountProvider, type AiAccountSpend } from "../ai-account.port";

/** What the simulated account holds until a test says otherwise: 100 US dollars. */
export const SIMULATED_BALANCE_MICRO_USD = 100_000_000;

/**
 * A pretend provider account for local work and tests: no money, no network. Tests set
 * `balanceMicroUsd`, `spendByDay` (what was billed on a day), or `failWith` to make the next reads fail.
 */
export class SimulatedAiAccount implements AiAccountProvider {
  readonly name = "simulated";
  balanceMicroUsd = SIMULATED_BALANCE_MICRO_USD;
  failWith: Error | null = null;
  spendByDay: Record<string, AiAccountSpend[]> = {};

  constructor(private readonly options: { log: ProviderLog; sleep?: (ms: number) => Promise<void>; callDelayMs?: number }) {}

  balance(): Promise<AiAccountBalance> {
    return callProvider({ provider: this.name, operation: AiAccountOperation.balance, log: this.options.log, sleep: this.options.sleep }, async () => {
      await simulatedWait(this.options.callDelayMs);
      if (this.failWith) throw this.failWith;
      return { balanceMicroUsd: this.balanceMicroUsd };
    });
  }

  spend(day: string): Promise<AiAccountSpend[]> {
    return callProvider({ provider: this.name, operation: AiAccountOperation.spend, log: this.options.log, sleep: this.options.sleep }, async () => {
      await simulatedWait(this.options.callDelayMs);
      if (this.failWith) throw this.failWith;
      return (this.spendByDay[day] ?? []).filter((row) => row.costMicroUsd !== 0);
    });
  }
}

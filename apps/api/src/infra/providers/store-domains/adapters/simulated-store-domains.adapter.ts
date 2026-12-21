import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { simulatedWait } from "../../simulations";
import { type HostnameState, StoreDomainErrorCode, StoreDomainOperation, type StoreDomainProvider } from "../store-domains.port";

/**
 * Pretend DNS and routing: asks nobody and connects at once. What it answers is read from the name
 * itself, so the API and the worker (two processes) agree without sharing anything:
 * a name with `unproved` in it has no proof record, `unpointed` is never pointed here, `securing`
 * waits for its certificate, `refused` is not taken and `away` cannot be asked. Every other name
 * is proved and live. Used locally and in tests; refused in production with every simulator.
 */
export class SimulatedStoreDomains implements StoreDomainProvider {
  readonly name = "simulated";
  readonly simulated = true;
  readonly target = "stores.example.com";
  /** Answers set by a test, over what the name says. Null: the service does not have it. */
  private readonly set = new Map<string, HostnameState | null>();
  private readonly proofs = new Map<string, boolean>();
  /** Calls made, for tests. */
  readonly calls: { operation: string; hostname: string }[] = [];

  constructor(private readonly options: { log: ProviderLog; callDelayMs?: number }) {}

  /** Forgets answers and calls: tests sharing one app start clean. */
  reset(): void {
    this.set.clear();
    this.proofs.clear();
    this.calls.length = 0;
  }

  willBe(hostname: string, state: HostnameState | null): void {
    this.set.set(hostname, state);
  }

  willProve(name: string, proved: boolean): void {
    this.proofs.set(name, proved);
  }

  hasProof(name: string): Promise<boolean> {
    return this.call(StoreDomainOperation.proof, name, () => this.proofs.get(name) ?? !name.includes("unproved"));
  }

  pointsHere(hostname: string): Promise<boolean> {
    return this.call(StoreDomainOperation.pointing, hostname, () => this.stateOf(hostname) !== "waiting");
  }

  connect(hostname: string): Promise<HostnameState> {
    return this.call(StoreDomainOperation.connect, hostname, () => {
      if (hostname.includes("refused")) throw new ProviderRejected(StoreDomainErrorCode.hostnameRefused);
      return this.stateOf(hostname);
    });
  }

  state(hostname: string): Promise<HostnameState | null> {
    return this.call(StoreDomainOperation.state, hostname, () => (this.set.has(hostname) ? this.set.get(hostname)! : this.stateOf(hostname)));
  }

  remove(hostname: string): Promise<void> {
    return this.call(StoreDomainOperation.remove, hostname, () => undefined);
  }

  private stateOf(hostname: string): HostnameState {
    return this.set.get(hostname) ?? (hostname.includes("unpointed") ? "waiting" : hostname.includes("securing") ? "securing" : "live");
  }

  private call<T>(operation: string, hostname: string, answer: () => T): Promise<T> {
    this.calls.push({ operation, hostname });
    return callProvider({ provider: this.name, operation, log: this.options.log }, async () => {
      await simulatedWait(this.options.callDelayMs);
      if (hostname.includes("away")) throw new ProviderUnavailable(ProviderErrorCode.unreachable, { retryable: false });
      return answer();
    });
  }
}

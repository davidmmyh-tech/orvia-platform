import { randomUUID } from "node:crypto";
import { callProvider, type ProviderLog, type RetryPolicy } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { type AiAccountBalance, AiAccountOperation, type AiAccountProvider, type AiAccountSpend } from "../ai-account.port";

export const RUNWARE_API_URL = "https://api.runware.ai/v1";

export interface RunwareAccountOptions {
  /** Never logged. */
  apiKey: string;
  log: ProviderLog;
  /** Tests pass a fake Runware; everything else uses the global fetch. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  policy?: Partial<RetryPolicy>;
}

/** Runware's bodies: `{ data: [task] }` or `{ errors: [{ code }] }`. Only these fields are read. */
interface RunwareBody {
  data?: Array<{ balance?: unknown; usage?: { model?: { data?: Array<{ model?: unknown; spend?: unknown }> } } }>;
  errors?: Array<{ code?: unknown }>;
}

/**
 * Runware's `accountManagement` task, operations `getDetails` and `getUsageActivity`
 * (docs/providers/runware/reference/models-api.md). The only file that reads the Runware account.
 * The answer also holds the team's names and emails and the API keys: none of it is read or logged.
 */
export class RunwareAccount implements AiAccountProvider {
  readonly name = "runware";
  private readonly fetch: typeof fetch;

  constructor(private readonly options: RunwareAccountOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  balance(): Promise<AiAccountBalance> {
    const { log, sleep, policy } = this.options;
    return callProvider({ provider: this.name, operation: AiAccountOperation.balance, log, sleep, policy }, async (signal) => {
      const res = await this.fetch(RUNWARE_API_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${this.options.apiKey}`, "content-type": "application/json" },
        // Reading the account changes nothing, so a new task id per attempt is safe.
        body: JSON.stringify([{ taskType: "accountManagement", taskUUID: randomUUID(), operation: "getDetails" }]),
        signal,
      });
      const body = (await res.json().catch(() => null)) as RunwareBody | null;
      if (!res.ok) throw failure(res.status, body);
      const balance = body?.data?.[0]?.balance;
      if (typeof balance !== "number" || !Number.isFinite(balance)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      return { balanceMicroUsd: Math.round(balance * 1_000_000) };
    });
  }

  spend(day: string): Promise<AiAccountSpend[]> {
    const { log, sleep, policy } = this.options;
    return callProvider({ provider: this.name, operation: AiAccountOperation.spend, log, sleep, policy }, async (signal) => {
      const res = await this.fetch(RUNWARE_API_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${this.options.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify([{ taskType: "accountManagement", taskUUID: randomUUID(), operation: "getUsageActivity", startDate: day, endDate: day, groupBy: ["model"], timezone: "UTC" }]),
        signal,
      });
      const body = (await res.json().catch(() => null)) as RunwareBody | null;
      if (!res.ok) throw failure(res.status, body);
      const rows = body?.data?.[0]?.usage?.model?.data;
      if (!Array.isArray(rows)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
      // One row per model and day; summed in case a model comes in several rows.
      const byModel = new Map<string, number>();
      for (const row of rows) {
        if (typeof row.model !== "string" || typeof row.spend !== "number" || !Number.isFinite(row.spend)) throw new ProviderUnavailable(ProviderErrorCode.badResponse, { retryable: false });
        byModel.set(row.model, (byModel.get(row.model) ?? 0) + Math.round(row.spend * 1_000_000));
      }
      return [...byModel].filter(([, costMicroUsd]) => costMicroUsd !== 0).map(([model, costMicroUsd]) => ({ model, costMicroUsd }));
    });
  }
}

function failure(status: number, body: RunwareBody | null) {
  const code = body?.errors?.[0]?.code;
  const vendorCode = typeof code === "string" ? code : undefined;
  if (status === 401 || status === 403) return new ProviderRejected(ProviderErrorCode.authFailed, { vendorCode });
  if (status === 429) return new ProviderUnavailable(ProviderErrorCode.rateLimited, { vendorCode });
  if (status >= 500) return new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}${status}`, { vendorCode });
  return new ProviderRejected(ProviderErrorCode.invalidRequest, { vendorCode });
}

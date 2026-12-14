import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { AiModelRate } from "../../../../generated/prisma/client";
import { StaffAlerts } from "../../../../infra/alerts/alerts.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { TEXT_MODEL, type TextModelSlot } from "../../../../infra/providers/ai/text-model.port";
import { ProviderError } from "../../../../infra/providers/provider-error";
import { AI_SETTING_ID, utcDay } from "./ai-gate";
import { AiEvent } from "./ai.events";

export type RatesRead = { status: "skipped" } | { status: "read"; rates: AiModelRate; changed: boolean } | { status: "failed"; errorCode: string };

/** After a failed first reading of a model's prices, the next try waits this long. */
const RETRY_AFTER_MS = 60_000;
const PRICE_FIELDS = ["inputMicroUsdPerMTok", "outputMicroUsdPerMTok", "cachedInputMicroUsdPerMTok", "cacheWriteMicroUsdPerMTok"] as const;

/**
 * The prices of the model in use (docs/features/ai-and-chat.md, Cost): read from the provider,
 * kept in one row per model, read again every day. A changed price alerts staff. Holds use the row;
 * staff never type a token price.
 */
@Injectable()
export class AiRates {
  private readonly failedAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly alerts: StaffAlerts,
    @Inject(TEXT_MODEL) private readonly provider: TextModelSlot,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiRates.name);
  }

  /** The model that answers: the one staff chose, else the provider's default. Null with no provider. */
  async model(): Promise<string | null> {
    if (!this.provider) return null;
    const setting = await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { textModel: true } });
    return setting?.textModel ?? this.provider.defaultModel;
  }

  current(model: string): Promise<AiModelRate | null> {
    return this.prisma.aiModelRate.findUnique({ where: { model } });
  }

  /**
   * The model's prices: the row when there is one, else read now (a model nobody has used yet).
   * Null when they cannot be read; the next try waits a minute, so a provider that is down is not
   * asked on every request.
   */
  async ensure(model: string): Promise<AiModelRate | null> {
    const row = await this.current(model);
    if (row) return row;
    const failed = this.failedAt.get(model);
    const waited = failed === undefined ? RETRY_AFTER_MS : this.clock.now().getTime() - failed;
    if (waited >= 0 && waited < RETRY_AFTER_MS) return null;
    const read = await this.read(model, { alert: false });
    if (read.status === "read") return read.rates;
    this.failedAt.set(model, this.clock.now().getTime());
    return null;
  }

  /** Reads the prices of the model in use. The daily job, and staff from the admin. */
  async refresh(): Promise<RatesRead> {
    const model = await this.model();
    return model ? this.read(model, { alert: true }) : { status: "skipped" };
  }

  /**
   * Reads one model's prices and keeps them. A price that differs from the row alerts staff. A
   * failed reading keeps the row; with `alert` it alerts staff, once a day. ProviderRejected is
   * thrown on, for a caller that wants to know the model is not offered.
   */
  async read(model: string, options: { alert: boolean; rethrowRejected?: boolean }): Promise<RatesRead> {
    const provider = this.provider;
    if (!provider) return { status: "skipped" };
    const now = this.clock.now();
    let read;
    try {
      read = await provider.rates(model);
    } catch (err) {
      const errorCode = err instanceof ProviderError ? err.errorCode : "ai_rates_error";
      if (!(err instanceof ProviderError)) this.logger.error({ event: AiEvent.ratesReadFailed, provider: provider.name, model, err }, "AI rates not read");
      if (options.rethrowRejected && err instanceof ProviderError) throw err;
      if (options.alert) await this.alerts.raise({ kind: "ai_rates_unreadable", key: `ai_rates_unreadable:${model}:${utcDay(now).name}`, detail: { provider: provider.name, model, errorCode } });
      return { status: "failed", errorCode };
    }

    const before = await this.current(model);
    const data = {
      provider: provider.name,
      inputMicroUsdPerMTok: read.inputMicroUsdPerMTok,
      outputMicroUsdPerMTok: read.outputMicroUsdPerMTok,
      cachedInputMicroUsdPerMTok: read.cachedInputMicroUsdPerMTok,
      cacheWriteMicroUsdPerMTok: read.cacheWriteMicroUsdPerMTok,
      cache: read.cache,
      thinking: read.thinking,
      fetchedAt: now,
    };
    const changed = before !== null && PRICE_FIELDS.some((field) => before[field] !== data[field]);
    const rates = await this.prisma.aiModelRate.upsert({ where: { model }, create: { model, ...data, changedAt: now }, update: { ...data, ...(changed ? { changedAt: now } : {}) } });
    this.failedAt.delete(model);
    if (changed) {
      await this.alerts.raise({
        kind: "ai_rate_changed",
        key: `ai_rate_changed:${model}:${now.toISOString()}`,
        detail: { provider: provider.name, model, inputBefore: before.inputMicroUsdPerMTok, inputAfter: rates.inputMicroUsdPerMTok, outputBefore: before.outputMicroUsdPerMTok, outputAfter: rates.outputMicroUsdPerMTok },
      });
    }
    this.logger.info({ event: AiEvent.ratesRead, provider: provider.name, model, changed, inputMicroUsdPerMTok: rates.inputMicroUsdPerMTok, outputMicroUsdPerMTok: rates.outputMicroUsdPerMTok }, "AI rates read");
    return { status: "read", rates, changed };
  }
}

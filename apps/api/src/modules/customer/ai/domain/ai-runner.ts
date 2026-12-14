import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { AiModelRate } from "../../../../generated/prisma/client";
import { StaffAlerts } from "../../../../infra/alerts/alerts.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { ProviderError, ProviderErrorCode } from "../../../../infra/providers/provider-error";
import { TEXT_MODEL, type TextFinish, TextModelErrorCode, type TextModelSlot, type TextTurn, type TextUsage } from "../../../../infra/providers/ai/text-model.port";
import { Credits } from "../../entitlements/entitlements.module";
import { AiBalance } from "./ai-balance";
import { type AiRateSet, costOf, creditsFor, estimateInput, holdCostOf, ratesFrom, stoppedCostOf } from "./ai-cost-rules";
import { AI_SETTING_ID, AiGate, type AiGateClosed, utcDay } from "./ai-gate";
import { AiRates } from "./ai-rates";
import { AiEvent } from "./ai.events";

/** How an action ended: written in full, stopped by the person (or the connection), or failed. */
export type AiStatus = "complete" | "stopped" | "failed";

/**
 * Where a call's cost came from: the provider's own number; its token counts at the rates (a
 * provider that reports no cost); an estimate (a reply stopped before the provider counted it);
 * or nothing (failed, or stopped before anything was written).
 */
export type AiCostSource = "provider" | "rates" | "estimate" | "none";

/** What an action wrote and what it cost: what the ledger and the reply keep. */
export interface AiOutcome {
  text: string;
  status: AiStatus;
  /** Why the model stopped; `length` means the reply was cut at the cap. Null when it did not finish. */
  finish: TextFinish | null;
  credits: number;
  costMicroUsd: number;
  costSource: AiCostSource;
  inputTokens: number;
  outputTokens: number;
  provider: string;
  model: string;
  /** Failed: the provider's error code, for logs. */
  errorCode?: string;
}

/** A started action: credits are held. `run` streams, then settles; it never throws. */
export interface AiRun {
  provider: string;
  model: string;
  run(signal: AbortSignal, onText: (text: string) => void): Promise<AiOutcome>;
}

export interface AiAction {
  accountId: string;
  workspaceId?: string;
  /** For the ledger and logs, for example `chat.reply`. */
  action: string;
  turns: TextTurn[];
  /** Always set: it is what the hold covers. */
  maxOutputTokens: number;
  /** Keep the system turns in the provider's cache this long, when the model can (work people come back to). */
  cache?: "5m" | "1h";
}

export const aiUnavailable = (why: string) => new AppException(ErrorCode.ai_unavailable, HttpStatus.SERVICE_UNAVAILABLE, why);

/** For the server's logs and Swagger; the customer sees one text for `ai_unavailable`. */
const GATE_CLOSED: Record<Exclude<AiGateClosed, null>, string> = {
  cap_unset: "The daily AI cap is not set",
  cap_reached: "The daily AI cap is reached",
  balance_empty: "The AI provider balance is empty",
};

/** The provider says the key or the balance is the problem: the balance is read again at once. */
const ACCOUNT_CODES = new Set<string>([ProviderErrorCode.authFailed, TextModelErrorCode.balanceEmpty]);

interface Priced {
  costMicroUsd: number;
  costSource: AiCostSource;
  inputTokens: number;
  outputTokens: number;
  usage: TextUsage | null;
}

/**
 * Runs AI actions (docs/features/ai-and-chat.md): checks that a provider is set, the model's prices
 * are known, staff set what a credit covers, and the gate is open (the daily cap, the provider
 * balance); holds the most the action may cost; streams the reply; then charges what it really
 * cost, gives the rest back and records the call. Every AI action goes through here, whatever the provider.
 */
@Injectable()
export class AiRunner {
  constructor(
    @Inject(TEXT_MODEL) private readonly provider: TextModelSlot,
    private readonly prisma: PrismaService,
    private readonly credits: Credits,
    private readonly gate: AiGate,
    private readonly rates: AiRates,
    private readonly balance: AiBalance,
    private readonly alerts: StaffAlerts,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiRunner.name);
  }

  /** Whether AI actions can run now. */
  async available(): Promise<boolean> {
    const ready = await this.ready();
    return ready.ok && (await this.gate.state()).closed === null;
  }

  /**
   * Starts an action: refused with `ai_unavailable` (no provider, no prices, or the gate closed),
   * `plan_required` or `credits_exhausted`, before anything is sent to the provider.
   */
  async start(input: AiAction): Promise<AiRun> {
    const ready = await this.ready();
    if (!ready.ok) throw aiUnavailable(ready.why);
    const closed = await this.gate.closed();
    if (closed) throw aiUnavailable(GATE_CLOSED[closed]);
    const { provider, rate, creditMicroUsd } = ready;
    const rates = ratesFrom(rate);
    const holdMicroUsd = holdCostOf(input.turns, input.maxOutputTokens, rates);
    const hold = await this.credits.hold(input.accountId, creditsFor(holdMicroUsd, creditMicroUsd), input.action);

    return {
      provider: provider.name,
      model: rate.model,
      run: async (signal, onText) => {
        let text = "";
        let taskId: string | null = null;
        let done: { usage: TextUsage; finish: TextFinish } | null = null;
        let status: AiStatus = "complete";
        let errorCode: string | undefined;
        let vendorCode: string | undefined;
        try {
          const request = { model: rate.model, turns: input.turns, maxOutputTokens: input.maxOutputTokens, signal, ...(rate.cache && input.cache ? { cache: input.cache } : {}), ...(rate.thinking ? { thinking: "off" as const } : {}) };
          for await (const piece of provider.stream(request)) {
            if (piece.type === "text") {
              text += piece.text;
              onText(piece.text);
            } else if (piece.type === "start") {
              taskId = piece.taskId;
            } else {
              done = { usage: piece.usage, finish: piece.finish };
            }
          }
        } catch (error) {
          if (signal.aborted) {
            status = "stopped";
          } else {
            status = "failed";
            errorCode = error instanceof ProviderError ? error.errorCode : "ai_error";
            vendorCode = error instanceof ProviderError ? error.vendorCode : undefined;
            if (!(error instanceof ProviderError)) this.logger.error({ event: AiEvent.failed, accountId: input.accountId, action: input.action, err: error }, "AI action failed");
          }
        }

        const priced = this.price(status, text, done?.usage ?? null, input.turns, rates);
        const asked = priced.costSource === "none" ? 0 : creditsFor(priced.costMicroUsd, creditMicroUsd);
        const taken = await this.credits.settle(hold, {
          credits: asked,
          detail: { status, costMicroUsd: priced.costMicroUsd, costSource: priced.costSource, inputTokens: priced.inputTokens, outputTokens: priced.outputTokens, provider: provider.name, model: rate.model, taskId },
        });
        // Unlimited credits take nothing; the reply still says what the action was worth.
        const credits = hold.unlimited ? asked : taken;
        const outcome: AiOutcome = { text, status, finish: done?.finish ?? null, credits, costMicroUsd: priced.costMicroUsd, costSource: priced.costSource, inputTokens: priced.inputTokens, outputTokens: priced.outputTokens, provider: provider.name, model: rate.model, errorCode };

        await this.record(input, outcome, { taskId, holdMicroUsd, holdCredits: hold.amount, rates, usage: priced.usage });
        await this.gate.spent(priced.costMicroUsd);
        await this.afterwards(outcome, holdMicroUsd, vendorCode);
        this.logger.info(
          { event: status === "failed" ? AiEvent.failed : AiEvent.ran, accountId: input.accountId, action: input.action, status, finish: outcome.finish, credits, costMicroUsd: priced.costMicroUsd, costSource: priced.costSource, provider: provider.name, model: rate.model, errorCode },
          "AI action ended",
        );
        return outcome;
      },
    };
  }

  /**
   * What the action cost. Complete: the provider's own cost, else its counts at the rates.
   * Stopped: no last event, so an estimate of what was written. Failed, or nothing written: nothing.
   */
  private price(status: AiStatus, text: string, usage: TextUsage | null, turns: TextTurn[], rates: AiRateSet): Priced {
    if (status === "failed" || (!usage && text === "")) return { costMicroUsd: 0, costSource: "none", inputTokens: usage?.inputTokens ?? 0, outputTokens: usage?.outputTokens ?? 0, usage };
    // The provider finished but counted nothing for text it wrote: as a stopped reply.
    if (!usage || (usage.costMicroUsd === null && usage.outputTokens === 0 && text !== "")) return { ...stoppedCostOf(turns, text, rates), costSource: "estimate", usage: null };
    return { costMicroUsd: costOf(usage, rates), costSource: usage.costMicroUsd === null ? "rates" : "provider", inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, usage };
  }

  /** One row per call, with numbers only. Never throws: the action already ran and is settled. */
  private async record(input: AiAction, outcome: AiOutcome, extra: { taskId: string | null; holdMicroUsd: number; holdCredits: number; rates: AiRateSet; usage: TextUsage | null }): Promise<void> {
    try {
      await this.prisma.aiCall.create({
        data: {
          taskId: extra.taskId,
          action: input.action,
          accountId: input.accountId,
          workspaceId: input.workspaceId ?? null,
          provider: outcome.provider,
          model: outcome.model,
          status: outcome.status,
          finish: outcome.finish,
          errorCode: outcome.errorCode ?? null,
          holdMicroUsd: extra.holdMicroUsd,
          holdCredits: extra.holdCredits,
          costMicroUsd: outcome.costMicroUsd,
          costSource: outcome.costSource,
          credits: outcome.credits,
          inputEstimate: estimateInput(input.turns),
          inputTokens: outcome.inputTokens,
          outputTokens: outcome.outputTokens,
          cachedTokens: extra.usage?.cachedTokens ?? 0,
          cacheWriteTokens: extra.usage?.cacheWriteTokens ?? 0,
          reasoningTokens: extra.usage?.reasoningTokens ?? 0,
          rateInput: extra.rates.input,
          rateOutput: extra.rates.output,
          rateCachedInput: extra.rates.cachedInput,
          rateCacheWrite: extra.rates.cacheWrite,
          createdAt: this.clock.now(),
        },
      });
    } catch (err) {
      this.logger.error({ event: AiEvent.callNotRecorded, accountId: input.accountId, action: input.action, err }, "AI call not recorded");
    }
  }

  /** What staff need to hear about. Never throws. */
  private async afterwards(outcome: AiOutcome, holdMicroUsd: number, vendorCode: string | undefined): Promise<void> {
    try {
      const day = utcDay(this.clock.now()).name;
      if (outcome.costMicroUsd > holdMicroUsd) {
        await this.alerts.raise({ kind: "ai_cost_above_hold", key: `ai_cost_above_hold:${outcome.model}:${day}`, detail: { provider: outcome.provider, model: outcome.model, holdMicroUsd, costMicroUsd: outcome.costMicroUsd } });
      }
      if (outcome.errorCode && ACCOUNT_CODES.has(outcome.errorCode)) {
        // An empty balance closes the gate; a refused key alerts. Both through the balance reading.
        await this.balance.check();
      } else if (outcome.errorCode === ProviderErrorCode.invalidRequest || outcome.errorCode === TextModelErrorCode.modelMissing) {
        await this.alerts.raise({ kind: "ai_call_refused", key: `ai_call_refused:${outcome.model}:${outcome.errorCode}:${day}`, detail: { provider: outcome.provider, model: outcome.model, errorCode: outcome.errorCode, vendorCode: vendorCode ?? null } });
      }
    } catch (err) {
      this.logger.error({ event: AiEvent.failed, err }, "AI follow-up failed");
    }
  }

  private async ready(): Promise<{ ok: true; provider: NonNullable<TextModelSlot>; rate: AiModelRate; creditMicroUsd: number } | { ok: false; why: string }> {
    const provider = this.provider;
    if (!provider) return { ok: false, why: "No AI provider is configured (AI_TEXT_PROVIDER=disabled)" };
    const setting = await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { creditMicroUsd: true, textModel: true } });
    if (!setting?.creditMicroUsd) return { ok: false, why: "What one credit covers is not set" };
    const rate = await this.rates.ensure(setting.textModel ?? provider.defaultModel);
    if (!rate) return { ok: false, why: "The model's prices could not be read" };
    return { ok: true, provider, rate, creditMicroUsd: setting.creditMicroUsd };
  }
}

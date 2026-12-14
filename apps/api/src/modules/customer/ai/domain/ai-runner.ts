import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { ProviderError } from "../../../../infra/providers/provider-error";
import { TEXT_MODEL, type TextModelSlot, type TextTurn, type TextUsage } from "../../../../infra/providers/ai/text-model.port";
import { Credits } from "../../entitlements/entitlements.module";
import { type AiPrices, costOf, creditsFor, estimateTokens, maxCostOf, pricesFrom } from "./ai-cost-rules";
import { AI_SETTING_ID, AiGate, type AiGateClosed } from "./ai-gate";
import { AiEvent } from "./ai.events";

/** How an action ended: written in full, stopped by the person (or the connection), or failed. */
export type AiStatus = "complete" | "stopped" | "failed";

/** What an action wrote and what it cost: what the ledger and the reply keep. */
export interface AiOutcome {
  text: string;
  status: AiStatus;
  credits: number;
  costMicroUsd: number;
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

export const aiUnavailable = (why: string) => new AppException(ErrorCode.ai_unavailable, HttpStatus.SERVICE_UNAVAILABLE, why);

/** For the server's logs and Swagger; the customer sees one text for `ai_unavailable`. */
const GATE_CLOSED: Record<Exclude<AiGateClosed, null>, string> = {
  cap_unset: "The daily AI cap is not set",
  cap_reached: "The daily AI cap is reached",
  balance_empty: "The AI provider balance is empty",
};

/**
 * Runs AI actions (docs/features/ai-and-chat.md): checks a provider and the prices are set and the
 * gate is open (the daily cap, the provider balance), holds
 * the most the action may cost, streams the reply, then settles what it really cost and gives the
 * rest back. Every AI action goes through here, whatever the provider.
 */
@Injectable()
export class AiRunner {
  constructor(
    @Inject(TEXT_MODEL) private readonly model: TextModelSlot,
    private readonly prisma: PrismaService,
    private readonly credits: Credits,
    private readonly gate: AiGate,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiRunner.name);
  }

  /** Whether AI actions can run now: a provider is configured, staff have set the prices, and the gate is open. */
  async available(): Promise<boolean> {
    return this.model !== null && (await this.prices()) !== null && (await this.gate.state()).closed === null;
  }

  /**
   * Starts an action: refused with `ai_unavailable` (no provider, prices not set, or the gate closed),
   * `plan_required` or `credits_exhausted`, before anything is sent to the provider.
   */
  async start(input: { accountId: string; action: string; turns: TextTurn[]; maxOutputTokens: number }): Promise<AiRun> {
    const model = this.model;
    if (!model) throw aiUnavailable("No AI provider is configured (AI_TEXT_PROVIDER=disabled)");
    const prices = await this.prices();
    if (!prices) throw aiUnavailable("AI prices are not set");
    const closed = await this.gate.closed();
    if (closed) throw aiUnavailable(GATE_CLOSED[closed]);
    const hold = await this.credits.hold(input.accountId, creditsFor(maxCostOf(input.turns, input.maxOutputTokens, prices), prices), input.action);

    return {
      provider: model.name,
      model: model.model,
      run: async (signal, onText) => {
        let text = "";
        let usage: TextUsage | null = null;
        let status: AiStatus = "complete";
        let errorCode: string | undefined;
        try {
          for await (const piece of model.stream({ turns: input.turns, maxOutputTokens: input.maxOutputTokens, signal })) {
            if (piece.type === "text") {
              text += piece.text;
              onText(piece.text);
            } else {
              usage = piece.usage;
            }
          }
        } catch (error) {
          if (signal.aborted) {
            status = "stopped";
          } else {
            status = "failed";
            errorCode = error instanceof ProviderError ? error.errorCode : "ai_error";
            if (!(error instanceof ProviderError)) this.logger.error({ event: AiEvent.failed, accountId: input.accountId, action: input.action, err: error }, "AI action failed");
          }
        }
        const outcome = this.price(status, text, usage, input.turns, prices, model.name, model.model, errorCode);
        await this.credits.settle(hold, {
          credits: outcome.credits,
          detail: { status, costMicroUsd: outcome.costMicroUsd, inputTokens: outcome.inputTokens, outputTokens: outcome.outputTokens, provider: model.name, model: model.model },
        });
        await this.gate.spent(outcome.costMicroUsd);
        this.logger.info(
          { event: status === "failed" ? AiEvent.failed : AiEvent.ran, accountId: input.accountId, action: input.action, status, credits: outcome.credits, costMicroUsd: outcome.costMicroUsd, provider: model.name, errorCode },
          "AI action ended",
        );
        return outcome;
      },
    };
  }

  /**
   * What the action is charged. Complete: the provider's counts. Stopped: what was written, its
   * tokens estimated, at least 1 credit when anything was written. Failed: nothing.
   */
  private price(status: AiStatus, text: string, usage: TextUsage | null, turns: TextTurn[], prices: AiPrices, provider: string, model: string, errorCode?: string): AiOutcome {
    const base = { text, status, provider, model, errorCode };
    if (status === "failed" || (!usage && text === "")) return { ...base, credits: 0, costMicroUsd: 0, inputTokens: usage?.inputTokens ?? 0, outputTokens: usage?.outputTokens ?? 0 };
    const counted = usage ?? { inputTokens: turns.reduce((sum, turn) => sum + estimateTokens(turn.content), 0), outputTokens: estimateTokens(text), costMicroUsd: null };
    const costMicroUsd = costOf(counted, prices);
    return { ...base, credits: creditsFor(costMicroUsd, prices), costMicroUsd, inputTokens: counted.inputTokens, outputTokens: counted.outputTokens };
  }

  private async prices(): Promise<AiPrices | null> {
    return pricesFrom(await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID } }));
  }
}

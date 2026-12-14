import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { StaffAlerts } from "../../../../infra/alerts/alerts.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { AI_ACCOUNT, type AiAccountSlot } from "../../../../infra/providers/ai-account/ai-account.port";
import { ProviderError } from "../../../../infra/providers/provider-error";
import { spendGap } from "./ai-cost-rules";
import { utcDay } from "./ai-gate";
import { AiEvent } from "./ai.events";

const DAY_MS = 24 * 60 * 60 * 1000;

export const AI_DAILY_QUEUE = "ai.daily";

export type SpendCheck = { status: "skipped" } | { status: "checked"; day: string; models: number; mismatches: number } | { status: "failed"; errorCode: string };

/**
 * Compares what Orvia counted with what the provider billed, by model, for the UTC day before
 * (docs/features/ai-and-chat.md, Cost). A gap above the margin alerts staff: it means a call was
 * billed and not counted, or counted and not billed. Calls priced from the rates alone (a provider
 * that reports no cost) are not the provider's bill, so they are left out.
 */
@Injectable()
export class AiSpendCheck {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly alerts: StaffAlerts,
    @Inject(AI_ACCOUNT) private readonly account: AiAccountSlot,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiSpendCheck.name);
  }

  async run(): Promise<SpendCheck> {
    const account = this.account;
    if (!account) return { status: "skipped" };
    const today = utcDay(this.clock.now()).date;
    const from = new Date(today.getTime() - DAY_MS);
    const day = utcDay(from).name;

    let billed;
    try {
      billed = await account.spend(day);
    } catch (err) {
      const errorCode = err instanceof ProviderError ? err.errorCode : "ai_spend_error";
      if (!(err instanceof ProviderError)) this.logger.error({ event: AiEvent.spendCheckFailed, provider: account.name, day, err }, "AI spend check failed");
      else this.logger.warn({ event: AiEvent.spendCheckFailed, provider: account.name, day, errorCode }, "AI spend check failed");
      return { status: "failed", errorCode };
    }
    const counted = await this.prisma.aiCall.groupBy({ by: ["model"], where: { provider: account.name, costSource: { in: ["provider", "estimate"] }, createdAt: { gte: from, lt: today } }, _sum: { costMicroUsd: true } });

    const ours = new Map(counted.map((row) => [row.model, row._sum.costMicroUsd ?? 0]));
    const theirs = new Map(billed.map((row) => [row.model, row.costMicroUsd]));
    const models = [...new Set([...ours.keys(), ...theirs.keys()])].sort();
    let mismatches = 0;
    for (const model of models) {
      const oursMicroUsd = ours.get(model) ?? 0;
      const theirsMicroUsd = theirs.get(model) ?? 0;
      if (!spendGap(oursMicroUsd, theirsMicroUsd).over) continue;
      mismatches += 1;
      await this.alerts.raise({ kind: "ai_spend_mismatch", key: `ai_spend_mismatch:${day}:${model}`, detail: { provider: account.name, day, model, oursMicroUsd, theirsMicroUsd } });
    }
    this.logger.info({ event: AiEvent.spendChecked, provider: account.name, day, models: models.length, mismatches }, "AI spend checked");
    return { status: "checked", day, models: models.length, mismatches };
  }
}

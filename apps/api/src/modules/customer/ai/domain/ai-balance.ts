import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { StaffAlerts } from "../../../../infra/alerts/alerts.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { AI_ACCOUNT, type AiAccountSlot } from "../../../../infra/providers/ai-account/ai-account.port";
import { ProviderError } from "../../../../infra/providers/provider-error";
import { AI_SETTING_ID, utcDay } from "./ai-gate";
import { AiEvent } from "./ai.events";

export const AI_BALANCE_QUEUE = "ai.check-balance";

export type BalanceCheck = { status: "skipped" } | { status: "read"; balanceMicroUsd: number } | { status: "failed"; errorCode: string };

/**
 * Reads the AI provider's prepaid balance, keeps the last reading, and alerts staff when it is low,
 * empty or cannot be read (docs/features/ai-and-chat.md, The gate). Each alert at most once a day.
 */
@Injectable()
export class AiBalance {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly alerts: StaffAlerts,
    @Inject(AI_ACCOUNT) private readonly account: AiAccountSlot,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiBalance.name);
  }

  async check(): Promise<BalanceCheck> {
    const account = this.account;
    if (!account) return { status: "skipped" };
    const now = this.clock.now();
    const day = utcDay(now).name;

    let balanceMicroUsd: number;
    try {
      ({ balanceMicroUsd } = await account.balance());
    } catch (err) {
      const errorCode = err instanceof ProviderError ? err.errorCode : "ai_balance_error";
      if (!(err instanceof ProviderError)) this.logger.error({ event: AiEvent.balanceCheckFailed, provider: account.name, err }, "AI balance check failed");
      await this.alerts.raise({ kind: "ai_balance_check_failed", key: `ai_balance_check_failed:${day}`, detail: { provider: account.name, errorCode } });
      return { status: "failed", errorCode };
    }

    await this.prisma.aiAccountBalance.upsert({ where: { provider: account.name }, create: { provider: account.name, balanceMicroUsd, checkedAt: now }, update: { balanceMicroUsd, checkedAt: now } });
    const setting = await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { balanceAlertMicroUsd: true } });
    const thresholdMicroUsd = setting?.balanceAlertMicroUsd == null ? null : Number(setting.balanceAlertMicroUsd);
    if (balanceMicroUsd <= 0) {
      await this.alerts.raise({ kind: "ai_balance_empty", key: `ai_balance_empty:${day}`, detail: { provider: account.name, balanceMicroUsd } });
    } else if (thresholdMicroUsd !== null && balanceMicroUsd < thresholdMicroUsd) {
      await this.alerts.raise({ kind: "ai_balance_low", key: `ai_balance_low:${day}`, detail: { provider: account.name, balanceMicroUsd, thresholdMicroUsd } });
    }
    this.logger.info({ event: AiEvent.balanceChecked, provider: account.name, balanceMicroUsd, thresholdMicroUsd }, "AI balance checked");
    return { status: "read", balanceMicroUsd };
  }
}

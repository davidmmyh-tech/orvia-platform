import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { StaffAlerts } from "../../../../infra/alerts/alerts.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { AI_ACCOUNT, type AiAccountSlot } from "../../../../infra/providers/ai-account/ai-account.port";
import { AiEvent } from "./ai.events";

export const AI_SETTING_ID = "product";

/** The UTC day a moment falls on, as the date the spend table is keyed by, and as `YYYY-MM-DD`. */
export const utcDay = (now: Date): { date: Date; name: string } => {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { date, name: date.toISOString().slice(0, 10) };
};

/** Why no AI action may start now; null when one may. */
export type AiGateClosed = "cap_unset" | "cap_reached" | "balance_empty" | null;

export interface AiGateState {
  /** Null until staff set it: AI actions are refused. */
  capMicroUsd: number | null;
  spentMicroUsd: number;
  /** The provider balance last read; null when none is watched or none was read yet. */
  balanceMicroUsd: number | null;
  closed: AiGateClosed;
}

/**
 * The gate every AI action passes before it starts (docs/features/ai-and-chat.md, The gate): a
 * cap on what AI may cost Orvia in one UTC day, all accounts together, and a provider balance
 * that is not empty. Running actions finish; only new ones are refused.
 */
@Injectable()
export class AiGate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly alerts: StaffAlerts,
    @Inject(AI_ACCOUNT) private readonly account: AiAccountSlot,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiGate.name);
  }

  async state(): Promise<AiGateState> {
    const day = utcDay(this.clock.now());
    const [setting, spend, balance] = await Promise.all([
      this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { dailyCapMicroUsd: true } }),
      this.prisma.aiDailySpend.findUnique({ where: { day: day.date } }),
      this.account ? this.prisma.aiAccountBalance.findUnique({ where: { provider: this.account.name } }) : null,
    ]);
    const capMicroUsd = setting?.dailyCapMicroUsd == null ? null : Number(setting.dailyCapMicroUsd);
    const spentMicroUsd = Number(spend?.costMicroUsd ?? 0n);
    const balanceMicroUsd = balance ? Number(balance.balanceMicroUsd) : null;
    const closed: AiGateClosed = capMicroUsd === null ? "cap_unset" : spentMicroUsd >= capMicroUsd ? "cap_reached" : balanceMicroUsd !== null && balanceMicroUsd <= 0 ? "balance_empty" : null;
    return { capMicroUsd, spentMicroUsd, balanceMicroUsd, closed };
  }

  /** Why a new action is refused now, or null. Reaching the cap alerts staff, once a day. */
  async closed(): Promise<AiGateClosed> {
    const state = await this.state();
    if (state.closed === "cap_reached") await this.alertCap(state);
    return state.closed;
  }

  /** Adds what an action cost to today's total. Never throws: the action already ran and is settled. */
  async spent(costMicroUsd: number): Promise<void> {
    if (costMicroUsd <= 0) return;
    const now = this.clock.now();
    const day = utcDay(now);
    try {
      await this.add(day.date, costMicroUsd, now);
      const state = await this.state();
      if (state.closed === "cap_reached") await this.alertCap(state);
    } catch (err) {
      this.logger.error({ event: AiEvent.spendNotRecorded, day: day.name, costMicroUsd, err }, "AI spend not recorded");
    }
  }

  private async add(day: Date, costMicroUsd: number, now: Date): Promise<void> {
    const write = () => this.prisma.aiDailySpend.upsert({ where: { day }, create: { day, costMicroUsd, updatedAt: now }, update: { costMicroUsd: { increment: costMicroUsd }, updatedAt: now } });
    // Two first actions of a day can both try to create the row: the second then updates it.
    await write().catch(write);
  }

  private async alertCap(state: AiGateState): Promise<void> {
    const day = utcDay(this.clock.now());
    const raised = await this.alerts.raise({ kind: "ai_daily_cap_reached", key: `ai_daily_cap_reached:${day.name}`, detail: { day: day.name, spentMicroUsd: state.spentMicroUsd, capMicroUsd: state.capMicroUsd } });
    if (raised) this.logger.warn({ event: AiEvent.capReached, day: day.name, spentMicroUsd: state.spentMicroUsd, capMicroUsd: state.capMicroUsd }, "Daily AI cap reached");
  }
}

import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { AiSetting } from "../../../../generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { TEXT_MODEL, type TextModelSlot } from "../../../../infra/providers/ai/text-model.port";
import { AI_ACCOUNT, type AiAccountSlot } from "../../../../infra/providers/ai-account/ai-account.port";
import { AI_SETTING_ID, AiBalance, AiGate, utcDay } from "../../../customer/ai/ai.module";
import type { AiBalanceCheckDto, AiSettingDto, AiSettingsStateDto, SetAiSettingsDto } from "./ai-settings.dto";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const FIELDS = ["inputMicroUsdPerMTok", "outputMicroUsdPerMTok", "creditMicroUsd", "dailyCapMicroUsd", "balanceAlertMicroUsd"] as const;

/** The two amounts kept as BIGINT come back as bigint; everything leaves as a number. */
const num = (value: number | bigint | null | undefined): number | null => (value == null ? null : Number(value));

export const AiSettingsEvent = { saved: "ai_settings.saved", balanceCheckRequested: "ai_settings.balance_check_requested" } as const;

/**
 * The AI settings (docs/features/ai-and-chat.md, Cost and The gate): what tokens cost, the cost one
 * credit covers, the daily cap and the balance alert level. Applies to actions from now; replies already charged keep what they cost.
 */
@Injectable()
export class AiSettings {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    @Inject(TEXT_MODEL) private readonly model: TextModelSlot,
    @Inject(AI_ACCOUNT) private readonly account: AiAccountSlot,
    private readonly gate: AiGate,
    private readonly balance: AiBalance,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiSettings.name);
  }

  async state(): Promise<AiSettingsStateDto> {
    const since = new Date(this.clock.now().getTime() - MONTH_MS);
    const [row, gate, reading, replies] = await Promise.all([
      this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID } }),
      this.gate.state(),
      this.account ? this.prisma.aiAccountBalance.findUnique({ where: { provider: this.account.name } }) : null,
      this.prisma.chatMessage.groupBy({
        by: ["provider", "status"],
        where: { role: "assistant", createdAt: { gte: since } },
        _count: { _all: true },
        _sum: { credits: true, costMicroUsd: true },
      }),
    ]);
    const byProvider = new Map<string, AiSettingsStateDto["usage"][number]>();
    for (const r of replies) {
      const name = r.provider ?? "unknown";
      const row = byProvider.get(name) ?? { provider: name, complete: 0, stopped: 0, failed: 0, credits: 0, costMicroUsd: 0 };
      row[r.status] += r._count._all;
      row.credits += r._sum.credits ?? 0;
      row.costMicroUsd += r._sum.costMicroUsd ?? 0;
      byProvider.set(name, row);
    }
    return {
      setting: row ? await this.toDto(row) : null,
      provider: { name: this.model?.name ?? null, model: this.model?.model ?? null },
      usage: [...byProvider.values()],
      today: { day: utcDay(this.clock.now()).name, spentMicroUsd: gate.spentMicroUsd, capMicroUsd: gate.capMicroUsd, closed: gate.closed },
      balance: this.account ? { provider: this.account.name, balanceMicroUsd: num(reading?.balanceMicroUsd), checkedAt: reading?.checkedAt.toISOString() ?? null } : null,
    };
  }

  /** Reads the provider's balance now, for after funds were added: the worker reads it only hourly. */
  async checkBalance(actorId: string): Promise<AiBalanceCheckDto> {
    const result = await this.balance.check();
    this.logger.info({ event: AiSettingsEvent.balanceCheckRequested, actorId, status: result.status }, "AI balance check requested");
    return { status: result.status, errorCode: result.status === "failed" ? result.errorCode : null, state: await this.state() };
  }

  async save(body: SetAiSettingsDto, actorId: string): Promise<AiSettingsStateDto> {
    const data = { inputMicroUsdPerMTok: body.inputMicroUsdPerMTok, outputMicroUsdPerMTok: body.outputMicroUsdPerMTok, creditMicroUsd: body.creditMicroUsd, dailyCapMicroUsd: body.dailyCapMicroUsd, balanceAlertMicroUsd: body.balanceAlertMicroUsd, updatedAt: this.clock.now(), updatedById: actorId };
    const saved = await this.prisma.$transaction(async (tx) => {
      const current = await tx.aiSetting.findUnique({ where: { id: AI_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The AI settings changed since they were read");
      const after = current ? await tx.aiSetting.update({ where: { id: AI_SETTING_ID }, data: { ...data, revision: current.revision + 1 } }) : await tx.aiSetting.create({ data: { id: AI_SETTING_ID, ...data } });
      const changed = FIELDS.filter((key) => num(current?.[key]) !== num(after[key]));
      if (changed.length) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.aiSettingsUpdated,
            target: { type: AuditTarget.aiSettings, id: AI_SETTING_ID },
            before: Object.fromEntries(changed.map((key) => [key, num(current?.[key])])),
            after: Object.fromEntries(changed.map((key) => [key, num(after[key])])),
          },
          tx,
        );
      }
      return after;
    });
    this.logger.info({ event: AiSettingsEvent.saved, actorId, revision: saved.revision }, "AI settings saved");
    return this.state();
  }

  private async toDto(row: AiSetting): Promise<AiSettingDto> {
    const staff = row.updatedById ? await this.prisma.staffUser.findUnique({ where: { id: row.updatedById }, select: { displayName: true } }) : null;
    return {
      inputMicroUsdPerMTok: row.inputMicroUsdPerMTok,
      outputMicroUsdPerMTok: row.outputMicroUsdPerMTok,
      creditMicroUsd: row.creditMicroUsd,
      dailyCapMicroUsd: num(row.dailyCapMicroUsd),
      balanceAlertMicroUsd: num(row.balanceAlertMicroUsd),
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: staff?.displayName ?? null,
    };
  }
}

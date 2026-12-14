import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { AiModelRate, AiSetting } from "../../../../generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { TEXT_MODEL, type TextModelSlot } from "../../../../infra/providers/ai/text-model.port";
import { AI_ACCOUNT, type AiAccountSlot } from "../../../../infra/providers/ai-account/ai-account.port";
import { ProviderError, ProviderRejected } from "../../../../infra/providers/provider-error";
import { AI_SETTING_ID, AiBalance, AiGate, AiRates, utcDay } from "../../../customer/ai/ai.module";
import type { AiBalanceCheckDto, AiModelOptionsDto, AiModelRatesDto, AiRatesRefreshDto, AiSettingDto, AiSettingsStateDto, SetAiSettingsDto } from "./ai-settings.dto";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const FIELDS = ["textModel", "creditMicroUsd", "dailyCapMicroUsd", "balanceAlertMicroUsd"] as const;

/** The two amounts kept as BIGINT come back as bigint; everything leaves as a number. */
const num = (value: number | bigint | null | undefined): number | null => (value == null ? null : Number(value));
/** A setting as the audit trail keeps it. */
const plain = (value: string | number | bigint | null | undefined): string | number | null => (typeof value === "string" ? value : num(value));

export const AiSettingsEvent = { saved: "ai_settings.saved", balanceCheckRequested: "ai_settings.balance_check_requested", ratesRefreshRequested: "ai_settings.rates_refresh_requested" } as const;

const toRates = (row: AiModelRate): AiModelRatesDto => ({
  model: row.model,
  inputMicroUsdPerMTok: row.inputMicroUsdPerMTok,
  outputMicroUsdPerMTok: row.outputMicroUsdPerMTok,
  cachedInputMicroUsdPerMTok: row.cachedInputMicroUsdPerMTok,
  cacheWriteMicroUsdPerMTok: row.cacheWriteMicroUsdPerMTok,
  cache: row.cache,
  fetchedAt: row.fetchedAt.toISOString(),
  changedAt: row.changedAt.toISOString(),
});

/**
 * The AI settings (docs/features/ai-and-chat.md, Cost and The gate): the model that answers, the cost one
 * credit covers, the daily cap and the balance alert level. Token prices are read from the provider, not set here. Applies to actions from now; replies already charged keep what they cost.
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
    private readonly rates: AiRates,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiSettings.name);
  }

  async state(): Promise<AiSettingsStateDto> {
    const since = new Date(this.clock.now().getTime() - MONTH_MS);
    const model = await this.rates.model();
    const [row, gate, reading, rates, calls, estimated, replies] = await Promise.all([
      this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID } }),
      this.gate.state(),
      this.account ? this.prisma.aiAccountBalance.findUnique({ where: { provider: this.account.name } }) : null,
      model ? this.rates.current(model) : null,
      this.prisma.aiCall.groupBy({ by: ["model"], where: { costSource: { not: "none" }, createdAt: { gte: since } }, _count: { _all: true }, _sum: { inputTokens: true, cachedTokens: true, outputTokens: true, costMicroUsd: true } }),
      this.prisma.aiCall.groupBy({ by: ["model"], where: { costSource: "estimate", createdAt: { gte: since } }, _count: { _all: true } }),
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
      provider: { name: this.model?.name ?? null, model, defaultModel: this.model?.defaultModel ?? null },
      rates: rates ? toRates(rates) : null,
      models: calls
        .map((c) => ({
          model: c.model,
          calls: c._count._all,
          inputTokens: c._sum.inputTokens ?? 0,
          cachedTokens: c._sum.cachedTokens ?? 0,
          outputTokens: c._sum.outputTokens ?? 0,
          costMicroUsd: c._sum.costMicroUsd ?? 0,
          estimated: estimated.find((e) => e.model === c.model)?._count._all ?? 0,
        }))
        .sort((a, b) => b.costMicroUsd - a.costMicroUsd),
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

  /** The models staff can choose, per use case, read from the provider now. One use case today: text. */
  async models(): Promise<AiModelOptionsDto> {
    if (!this.model) return { text: [] };
    try {
      return { text: await this.model.models() };
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      throw new AppException(ErrorCode.ai_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The provider's models could not be read");
    }
  }

  /** Reads the prices of the model in use now: the worker reads them only once a day. */
  async refreshRates(actorId: string): Promise<AiRatesRefreshDto> {
    const result = await this.rates.refresh();
    this.logger.info({ event: AiSettingsEvent.ratesRefreshRequested, actorId, status: result.status }, "AI rates refresh requested");
    return { status: result.status, errorCode: result.status === "failed" ? result.errorCode : null, state: await this.state() };
  }

  /**
   * A model newly chosen must be one the provider offers, with prices we can hold for: they are
   * read before the setting is saved. A provider that cannot be reached refuses the change too.
   */
  private async assertModel(textModel: string | null): Promise<void> {
    if (textModel === null) return;
    const current = await this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID }, select: { textModel: true } });
    if (current?.textModel === textModel) return;
    const unknown = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "The model is not a live text model priced by the token", [{ field: "textModel", rule: "unknown_model" }]);
    if (!this.model) throw unknown();
    let read;
    try {
      read = await this.rates.read(textModel, { alert: false, rethrowRejected: true });
    } catch (error) {
      if (error instanceof ProviderRejected) throw unknown();
      throw new AppException(ErrorCode.ai_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The provider's prices could not be read");
    }
    if (read.status !== "read") throw new AppException(ErrorCode.ai_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The provider's prices could not be read");
  }

  async save(body: SetAiSettingsDto, actorId: string): Promise<AiSettingsStateDto> {
    await this.assertModel(body.textModel);
    const data = { textModel: body.textModel, creditMicroUsd: body.creditMicroUsd, dailyCapMicroUsd: body.dailyCapMicroUsd, balanceAlertMicroUsd: body.balanceAlertMicroUsd, updatedAt: this.clock.now(), updatedById: actorId };
    const saved = await this.prisma.$transaction(async (tx) => {
      const current = await tx.aiSetting.findUnique({ where: { id: AI_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The AI settings changed since they were read");
      const after = current ? await tx.aiSetting.update({ where: { id: AI_SETTING_ID }, data: { ...data, revision: current.revision + 1 } }) : await tx.aiSetting.create({ data: { id: AI_SETTING_ID, ...data } });
      const changed = FIELDS.filter((key) => plain(current?.[key]) !== plain(after[key]));
      if (changed.length) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.aiSettingsUpdated,
            target: { type: AuditTarget.aiSettings, id: AI_SETTING_ID },
            before: Object.fromEntries(changed.map((key) => [key, plain(current?.[key])])),
            after: Object.fromEntries(changed.map((key) => [key, plain(after[key])])),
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
      textModel: row.textModel,
      creditMicroUsd: row.creditMicroUsd,
      dailyCapMicroUsd: num(row.dailyCapMicroUsd),
      balanceAlertMicroUsd: num(row.balanceAlertMicroUsd),
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: staff?.displayName ?? null,
    };
  }
}

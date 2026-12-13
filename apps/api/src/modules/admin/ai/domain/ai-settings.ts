import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import type { AiSetting } from "../../../../generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { TEXT_MODEL, type TextModelSlot } from "../../../../infra/providers/ai/text-model.port";
import { AI_SETTING_ID } from "../../../customer/ai/ai.module";
import type { AiSettingDto, AiSettingsStateDto, SetAiSettingsDto } from "./ai-settings.dto";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const FIELDS = ["inputMicroUsdPerMTok", "outputMicroUsdPerMTok", "creditMicroUsd"] as const;

export const AiSettingsEvent = { saved: "ai_settings.saved" } as const;

/**
 * The AI settings (docs/features/ai-and-chat.md, Cost): what tokens cost, and the cost one credit
 * covers. Applies to actions from now; replies already charged keep what they cost.
 */
@Injectable()
export class AiSettings {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    @Inject(TEXT_MODEL) private readonly model: TextModelSlot,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiSettings.name);
  }

  async state(): Promise<AiSettingsStateDto> {
    const since = new Date(this.clock.now().getTime() - MONTH_MS);
    const [row, replies] = await Promise.all([
      this.prisma.aiSetting.findUnique({ where: { id: AI_SETTING_ID } }),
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
    };
  }

  async save(body: SetAiSettingsDto, actorId: string): Promise<AiSettingsStateDto> {
    const data = { inputMicroUsdPerMTok: body.inputMicroUsdPerMTok, outputMicroUsdPerMTok: body.outputMicroUsdPerMTok, creditMicroUsd: body.creditMicroUsd, updatedAt: this.clock.now(), updatedById: actorId };
    const saved = await this.prisma.$transaction(async (tx) => {
      const current = await tx.aiSetting.findUnique({ where: { id: AI_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The AI settings changed since they were read");
      const after = current ? await tx.aiSetting.update({ where: { id: AI_SETTING_ID }, data: { ...data, revision: current.revision + 1 } }) : await tx.aiSetting.create({ data: { id: AI_SETTING_ID, ...data } });
      const changed = FIELDS.filter((key) => (current?.[key] ?? null) !== after[key]);
      if (changed.length) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.aiSettingsUpdated,
            target: { type: AuditTarget.aiSettings, id: AI_SETTING_ID },
            before: Object.fromEntries(changed.map((key) => [key, current?.[key] ?? null])),
            after: Object.fromEntries(changed.map((key) => [key, after[key]])),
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
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: staff?.displayName ?? null,
    };
  }
}

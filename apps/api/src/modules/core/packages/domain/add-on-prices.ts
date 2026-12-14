import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { AddOnSetting, Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { ADD_ON_FEATURES, ADD_ON_SETTING_ID, parseAddOnPrices } from "@/modules/core/billing/billing.module";
import type { AddOnFeature } from "@/modules/core/entitlements/entitlements.module";
import type { AddOnPriceSettingDto, AddOnPricesStateDto, SetAddOnPricesDto } from "./add-on-prices.dto";
import { invalidFields } from "./errors";
import { flatten } from "./package-rules";
import { PackagesEvent } from "./packages.events";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Add-on prices for every package (add-ons-and-credits.md): a unit price per region for an extra
 * person, an extra workspace and a credit pack, and the pack's size. Applies to purchases from now;
 * nothing bought before changes.
 */
@Injectable()
export class AddOnPrices {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AddOnPrices.name);
  }

  async state(): Promise<AddOnPricesStateDto> {
    const since = new Date(this.clock.now().getTime() - MONTH_MS);
    const [row, sales, totals, counts, accountsAtZero] = await Promise.all([
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID } }),
      this.prisma.payment.groupBy({
        by: ["addOnFeature", "slot"],
        where: { purpose: "add_on", kind: "charge", status: "succeeded", settledAt: { gte: since } },
        _count: { _all: true },
        _sum: { addOnQuantity: true },
      }),
      this.prisma.payment.groupBy({ by: ["currency"], where: { purpose: "add_on", kind: "charge", status: "succeeded", settledAt: { gte: since } }, _sum: { amount: true } }),
      this.counters.read(30),
      this.prisma.creditBalance.count({ where: { monthly: 0, packs: 0, allowance: { not: null }, nextResetAt: { not: null } } }),
    ]);
    return {
      setting: row ? await this.toDto(row) : null,
      sales: sales.flatMap((s) => (s.addOnFeature ? [{ feature: s.addOnFeature as AddOnFeature, region: s.slot, purchases: s._count._all, quantity: s._sum.addOnQuantity ?? 0 }] : [])),
      totals: totals.map((t) => ({ currency: t.currency, amount: t._sum.amount ?? 0 })),
      days: counts.days,
      credits: { credits_spent: counts.series.credits_spent, credits_refused: counts.series.credits_refused },
      accountsAtZero,
    };
  }

  async save(body: SetAddOnPricesDto, actorId: string): Promise<AddOnPricesStateDto> {
    const packPriced = body.prices.aiCredits.egypt !== null || body.prices.aiCredits.global !== null;
    if (packPriced && body.creditPackSize === null) throw invalidFields([{ field: "creditPackSize", rule: "required" }]);
    const prices = Object.fromEntries(ADD_ON_FEATURES.map((f) => [f, { egypt: body.prices[f].egypt, global: body.prices[f].global }]));
    const data = { prices: prices as Prisma.InputJsonValue, creditPackSize: body.creditPackSize, updatedAt: this.clock.now(), updatedById: actorId };

    const saved = await this.prisma.$transaction(async (tx) => {
      const current = await tx.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The add-on prices changed since they were read");
      const after = current
        ? await tx.addOnSetting.update({ where: { id: ADD_ON_SETTING_ID }, data: { ...data, revision: current.revision + 1 } })
        : await tx.addOnSetting.create({ data: { id: ADD_ON_SETTING_ID, ...data } });
      const flatBefore = current ? audited(current) : {};
      const flatAfter = audited(after);
      const changed = Object.keys(flatAfter).filter((key) => flatBefore[key] !== flatAfter[key]);
      if (changed.length) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.addOnPricesUpdated,
            target: { type: AuditTarget.addOnPrices, id: ADD_ON_SETTING_ID },
            before: Object.fromEntries(changed.map((key) => [key, flatBefore[key] ?? null])),
            after: Object.fromEntries(changed.map((key) => [key, flatAfter[key] ?? null])),
          },
          tx,
        );
      }
      return after;
    });
    this.logger.info({ event: PackagesEvent.addOnPricesSaved, actorId, revision: saved.revision }, "Add-on prices saved");
    return this.state();
  }

  private async toDto(row: AddOnSetting): Promise<AddOnPriceSettingDto> {
    const staff = row.updatedById ? await this.prisma.staffUser.findUnique({ where: { id: row.updatedById }, select: { displayName: true } }) : null;
    return {
      prices: parseAddOnPrices(row.prices),
      creditPackSize: row.creditPackSize,
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: staff?.displayName ?? null,
    };
  }
}

/** The prices as flat audit fields: `prices.users.egypt`, `creditPackSize`. */
const audited = (row: AddOnSetting) => flatten({ prices: parseAddOnPrices(row.prices) as unknown as Record<string, unknown>, creditPackSize: row.creditPackSize });

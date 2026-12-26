import { HttpStatus, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { AddOnSetting, Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { ADD_ON_FEATURES, ADD_ON_SETTING_ID, LINE_FEATURES, lineTerms, parseAddOnPrices, parseLinePrices, undercut } from "@/modules/core/billing/billing.module";
import type { BoughtAddOnFeature } from "@/modules/core/entitlements/entitlements.module";
import type { AddOnPriceSettingDto, AddOnPricesStateDto, SetAddOnPricesDto, UndercutDto } from "./add-on-prices.dto";
import type { PackageNameDto } from "./package.dto";
import { invalidFields } from "./errors";
import { flatten, storedLimits } from "./package-rules";
import { Packages } from "./packages";
import { PackagesEvent } from "./packages.events";

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Add-on prices for every package (add-ons-and-credits.md): a unit price in EGP for an extra
 * person and a credit pack, and the pack's size. Applies to purchases from now;
 * nothing bought before changes. Also the monthly prices of the renewing lines (renewing-lines.md):
 * a purchase from now and the next renewal use them; a line already paid keeps its price until then.
 */
@Injectable()
export class AddOnPrices {
  constructor(
    private readonly prisma: PrismaService,
    private readonly packages: Packages,
    private readonly audit: AuditLog,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AddOnPrices.name);
  }

  async state(): Promise<AddOnPricesStateDto> {
    const since = new Date(this.clock.now().getTime() - MONTH_MS);
    const [row, sales, totals, counts, accountsAtZero, slots, lockedWorkspaces] = await Promise.all([
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID } }),
      this.prisma.payment.groupBy({
        by: ["addOnFeature"],
        where: { purpose: "add_on", kind: "charge", status: "succeeded", settledAt: { gte: since } },
        _count: { _all: true },
        _sum: { addOnQuantity: true },
      }),
      this.prisma.payment.groupBy({ by: ["currency"], where: { purpose: "add_on", kind: "charge", status: "succeeded", settledAt: { gte: since } }, _sum: { amount: true } }),
      this.counters.read(30),
      this.prisma.creditBalance.count({ where: { monthly: 0, packs: 0, allowance: { not: null }, nextResetAt: { not: null } } }),
      this.prisma.subscriptionLine.groupBy({ by: ["feature", "renews"], where: { endedAt: null }, _count: { _all: true } }),
      this.prisma.workspace.count({ where: { lockedAt: { not: null } } }),
    ]);
    const slotCount = (feature: (typeof LINE_FEATURES)[number], renews?: boolean): number =>
      slots.filter((s) => s.feature === feature && (renews === undefined || s.renews === renews)).reduce((sum, s) => sum + s._count._all, 0);
    return {
      setting: row ? await this.toDto(row) : null,
      sales: sales.flatMap((s) => (s.addOnFeature ? [{ feature: s.addOnFeature as BoughtAddOnFeature, purchases: s._count._all, quantity: s._sum.addOnQuantity ?? 0 }] : [])),
      totals: totals.map((t) => ({ currency: t.currency, amount: t._sum.amount ?? 0 })),
      days: counts.days,
      credits: { credits_spent: counts.series.credits_spent, credits_refused: counts.series.credits_refused },
      accountsAtZero,
      lines: {
        workspaces: { paid: slotCount("workspaces"), stopping: slotCount("workspaces", false) },
        websites: { paid: slotCount("websites"), stopping: slotCount("websites", false) },
        aiCredits: { paid: slotCount("aiCredits"), stopping: slotCount("aiCredits", false) },
        lockedWorkspaces,
      },
      undercuts: await this.undercuts(row),
    };
  }

  /**
   * Where the saved block price makes a package with blocks cheaper than the next package up by
   * credits, for a period both sell: nobody would buy the next one. Said to staff, never refused.
   */
  private async undercuts(setting: AddOnSetting | null): Promise<UndercutDto[]> {
    const { prices, creditBlockSize } = lineTerms(setting);
    if (prices.aiCredits === null || creditBlockSize === null) return [];
    const block = { credits: creditBlockSize, monthlyPrice: prices.aiCredits };
    const rows = await this.prisma.package.findMany({ where: { status: "active" }, select: { currentVersion: true, versions: { select: { version: true, name: true, limits: true, prices: { select: { period: true, amount: true } } } } } });
    const packages = rows
      .flatMap((row) => {
        const version = row.versions.find((each) => each.version === row.currentVersion);
        const credits = version && storedLimits(version.limits).aiCredits;
        return version && credits && !credits.unlimited ? [{ name: version.name as unknown as PackageNameDto, credits: credits.max, prices: version.prices }] : [];
      })
      .sort((a, b) => a.credits - b.credits);
    return packages.flatMap((small, i) => {
      const next = packages.slice(i + 1).find((each) => each.credits > small.credits);
      if (!next) return [];
      return small.prices.flatMap(({ period, amount }) => {
        const nextAmount = next.prices.find((price) => price.period === period)?.amount;
        const found = nextAmount === undefined ? null : undercut({ credits: small.credits, amount }, { credits: next.credits, amount: nextAmount }, block, period);
        return found ? [{ package: small.name, next: next.name, period, ...found, nextAmount: nextAmount! }] : [];
      });
    });
  }

  async save(body: SetAddOnPricesDto, actorId: string): Promise<AddOnPricesStateDto> {
    if (body.prices.aiCredits !== null && body.creditPackSize === null) throw invalidFields([{ field: "creditPackSize", rule: "required" }]);
    if (body.linePrices && body.linePrices.aiCredits !== null && !body.creditBlockSize) throw invalidFields([{ field: "creditBlockSize", rule: "required" }]);
    const prices = Object.fromEntries(ADD_ON_FEATURES.map((f) => [f, body.prices[f]]));
    // Left out: the lines' prices stay as they are (an older admin page does not send them).
    const linePrices = body.linePrices && Object.fromEntries(LINE_FEATURES.map((f) => [f, body.linePrices![f]]));
    const data = { prices: prices as Prisma.InputJsonValue, creditPackSize: body.creditPackSize, ...(linePrices ? { linePrices: linePrices as Prisma.InputJsonValue, creditBlockSize: body.creditBlockSize ?? null } : {}), updatedAt: this.clock.now(), updatedById: actorId };

    const { saved, linesChanged } = await this.prisma.$transaction(async (tx) => {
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
      return { saved: after, linesChanged: changed.some((key) => key.startsWith("linePrices.") || key === "creditBlockSize") };
    });
    // The packages' cards show what the extras cost.
    if (linesChanged) await this.packages.refreshPublic(actorId);
    this.logger.info({ event: PackagesEvent.addOnPricesSaved, actorId, revision: saved.revision }, "Add-on prices saved");
    return this.state();
  }

  private async toDto(row: AddOnSetting): Promise<AddOnPriceSettingDto> {
    const staff = row.updatedById ? await this.prisma.staffUser.findUnique({ where: { id: row.updatedById }, select: { displayName: true } }) : null;
    return {
      prices: parseAddOnPrices(row.prices),
      linePrices: parseLinePrices(row.linePrices),
      creditPackSize: row.creditPackSize,
      creditBlockSize: row.creditBlockSize,
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: staff?.displayName ?? null,
    };
  }
}

/** The prices as flat audit fields: `prices.users`, `linePrices.workspaces`, `creditPackSize`, `creditBlockSize`. */
const audited = (row: AddOnSetting) =>
  flatten({ prices: parseAddOnPrices(row.prices) as unknown as Record<string, unknown>, linePrices: parseLinePrices(row.linePrices) as unknown as Record<string, unknown>, creditPackSize: row.creditPackSize, creditBlockSize: row.creditBlockSize });

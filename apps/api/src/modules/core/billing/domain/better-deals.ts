import { Injectable } from "@nestjs/common";
import type { BillingPeriod } from "@/generated/prisma/enums";
import { PrismaService } from "@/infra/database/prisma.service";
import { Entitlements, type Limits } from "@/modules/core/entitlements/entitlements.module";
import { betterDeal, type DealContents, withExtras } from "./better-deal-rules";
import type { BetterDealDto, LocalizedTextDto } from "./billing.dto";

/** What the owner chose: a package on sale, what is added to it, and what all of it comes to. */
export interface DealChoice {
  packageId: string;
  period: BillingPeriod;
  total: number;
  extras: { workspaces: number; websites: number; credits: number };
}

const VERSION = { version: true, name: true, limits: true, rolloverEnabled: true, rolloverCap: true, websitesCovered: true, includesMarketing: true, includesOwnDomain: true, customDesigns: true, prices: { select: { period: true, amount: true } } } as const;

/**
 * The better-deal hint for an account (docs/features/billing/customize-a-plan.md): every package on
 * sale for the period, read as this account would have it (staff limits and gifts counted), against
 * what it chose. The rule itself is `betterDeal`; the landing asks it of the public list.
 */
@Injectable()
export class BetterDeals {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
  ) {}

  async find(accountId: string, choice: DealChoice): Promise<BetterDealDto | null> {
    const [rows, under] = await Promise.all([
      this.prisma.package.findMany({ where: { status: "active" }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, key: true, currentVersion: true, versions: { select: VERSION } } }),
      this.entitlements.limitsUnder(accountId),
    ]);
    const packages = rows.flatMap((row) => {
      const version = row.versions.find((each) => each.version === row.currentVersion);
      return version ? [{ packageId: row.id, key: row.key, name: version.name as unknown as LocalizedTextDto, prices: version.prices, contents: contentsOf(version, under(version.limits)) }] : [];
    });
    const chosen = packages.find((each) => each.packageId === choice.packageId);
    if (!chosen) return null;
    const offers = packages.flatMap(({ prices, ...each }) => {
      const price = prices.find((cell) => cell.period === choice.period);
      return price ? [{ ...each, amount: price.amount }] : [];
    });
    return toBetterDealDto(betterDeal({ packageId: choice.packageId, contents: withExtras(chosen.contents, choice.extras), total: choice.total }, offers));
  }
}

function contentsOf(version: { websitesCovered: number; includesMarketing: boolean; includesOwnDomain: boolean; customDesigns: number; rolloverEnabled: boolean; rolloverCap: number | null }, limits: Limits): DealContents {
  return {
    includesMarketing: version.includesMarketing,
    includesOwnDomain: version.includesOwnDomain,
    websites: version.websitesCovered,
    customDesigns: version.customDesigns,
    ...limits,
    rollover: { enabled: version.rolloverEnabled, cap: version.rolloverCap },
  };
}

/** The hint as both quotes answer it: the package, its price, what it saves and what is more. */
export const toBetterDealDto = (deal: ReturnType<typeof betterDeal<{ packageId: string; key: string; name: LocalizedTextDto; contents: DealContents; amount: number }>>): BetterDealDto | null =>
  deal && { packageId: deal.offer.packageId, packageKey: deal.offer.key, name: deal.offer.name, amount: deal.offer.amount, saving: deal.saving, more: deal.more };

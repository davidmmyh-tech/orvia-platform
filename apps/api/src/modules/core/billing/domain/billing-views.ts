import type { Payment, RefundRequest, Subscription, SubscriptionPeriod } from "@/generated/prisma/client";
import type { AddOnFeature } from "./add-ons/add-on-rules";
import type { AdminPaymentDto, LocalizedTextDto, PackageRefDto, PaymentDto, SubscriptionDto, SubscriptionPeriodDto } from "./billing.dto";

/** How a subscription is read for its views: its packages' current names and its latest period. */
export const SUBSCRIPTION_VIEW = {
  package: { select: { id: true, key: true, currentVersion: true, versions: { select: { version: true, name: true } } } },
  scheduledPackage: { select: { id: true, key: true, currentVersion: true, versions: { select: { version: true, name: true } } } },
  periods: { orderBy: { number: "desc" }, take: 1 },
  payments: { where: { kind: "charge" }, orderBy: { createdAt: "desc" }, take: 1, select: { simulated: true } },
} as const;

type PackageRow = { id: string; key: string; currentVersion: number; versions: { version: number; name: unknown }[] };
export type SubscriptionRow = Subscription & { package: PackageRow; scheduledPackage: PackageRow | null; periods: SubscriptionPeriod[]; payments: { simulated: boolean }[] };

const iso = (date: Date | null) => date?.toISOString() ?? null;

const packageRef = (row: PackageRow): PackageRefDto => ({
  id: row.id,
  key: row.key,
  name: (row.versions.find((v) => v.version === row.currentVersion)?.name ?? { en: row.key, ar: row.key }) as unknown as LocalizedTextDto,
});

export function toPeriodDto(period: SubscriptionPeriod): SubscriptionPeriodDto {
  return {
    number: period.number,
    startsAt: period.startsAt.toISOString(),
    endsAt: period.endsAt.toISOString(),
    period: period.period,
    region: period.region,
    amount: period.amount,
    currency: period.currency,
    name: period.name as unknown as LocalizedTextDto,
    limits: period.limits as unknown as Record<string, unknown>,
    rolloverEnabled: period.rolloverEnabled,
    rolloverCap: period.rolloverCap,
  };
}

export function toSubscriptionDto(row: SubscriptionRow, checkoutUrl: string | null = null): SubscriptionDto {
  const current = row.periods[0];
  return {
    id: row.id,
    status: row.status,
    package: packageRef(row.package),
    period: row.period,
    currentPeriod: current ? toPeriodDto(current) : null,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    scheduledChange: row.scheduledPackage && row.scheduledPeriod ? { package: packageRef(row.scheduledPackage), period: row.scheduledPeriod } : null,
    nextRetryAt: iso(row.nextRetryAt),
    simulated: row.payments[0]?.simulated ?? false,
    checkoutUrl,
    createdAt: row.createdAt.toISOString(),
    canceledAt: iso(row.canceledAt),
    endReason: row.endReason,
  };
}

/** How a payment is read for its views. */
export const PAYMENT_VIEW = {
  packageVersion: { select: { name: true } },
  period: { select: { startsAt: true, endsAt: true } },
  refunds: { select: { amount: true, status: true } },
  refundRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, createdAt: true } },
} as const;

export type PaymentRow = Payment & {
  packageVersion: { name: unknown } | null;
  period: { startsAt: Date; endsAt: Date } | null;
  refunds: { amount: number; status: Payment["status"] }[];
  refundRequests: Pick<RefundRequest, "id" | "status" | "createdAt">[];
};

export function toPaymentDto(row: PaymentRow): PaymentDto {
  const request = row.refundRequests[0];
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    amount: row.amount,
    currency: row.currency,
    receiptNumber: row.receiptNumber,
    createdAt: row.createdAt.toISOString(),
    settledAt: iso(row.settledAt),
    simulated: row.simulated,
    card: row.cardBrand && row.cardLast4 ? { brand: row.cardBrand, last4: row.cardLast4 } : null,
    failureCode: row.failureCode,
    packageName: (row.packageVersion?.name as LocalizedTextDto | undefined) ?? null,
    addOn: row.addOnFeature && row.addOnQuantity ? { feature: row.addOnFeature as AddOnFeature, quantity: row.addOnQuantity, credits: row.addOnCredits } : null,
    period: row.billingPeriod,
    periodStartsAt: iso(row.period?.startsAt ?? null),
    periodEndsAt: iso(row.period?.endsAt ?? null),
    refundOfId: row.refundOfId,
    refunded: row.refunds.filter((r) => r.status === "succeeded").reduce((sum, r) => sum + r.amount, 0),
    refundRequest: request ? { id: request.id, status: request.status, createdAt: request.createdAt.toISOString() } : null,
  };
}

export function toAdminPaymentDto(row: PaymentRow): AdminPaymentDto {
  return { ...toPaymentDto(row), accountId: row.accountId, slot: row.slot, provider: row.provider, purpose: row.purpose };
}

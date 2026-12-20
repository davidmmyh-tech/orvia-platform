import type { Payment, PaymentLine, RefundRequest, Subscription, SubscriptionPeriod } from "@/generated/prisma/client";
import type { BoughtAddOnFeature } from "@/modules/core/entitlements/entitlements.module";
import type { AdminPaymentDto, LocalizedTextDto, PackageRefDto, PaymentDto, SubscriptionDto, SubscriptionPeriodDto } from "./billing.dto";
import { paidAheadDates } from "./billing-rules";

/** How a subscription is read for its views: its packages' current names and its latest period. */
export const SUBSCRIPTION_VIEW = {
  package: { select: { id: true, key: true, currentVersion: true, versions: { select: { version: true, name: true } } } },
  scheduledPackage: { select: { id: true, key: true, currentVersion: true, versions: { select: { version: true, name: true } } } },
  periods: { orderBy: { number: "desc" }, take: 1, include: { payment: { select: { simulated: true } } } },
  // The next period's payment, if any: paid ahead (not started, not refunded) or waiting for its provider.
  payments: { where: { kind: "charge", purpose: "renewal", status: { not: "failed" }, period: { is: null }, refunds: { none: {} } }, orderBy: { createdAt: "desc" }, take: 1, select: { simulated: true, status: true } },
} as const;

type PackageRow = { id: string; key: string; currentVersion: number; versions: { version: number; name: unknown }[] };
export type SubscriptionRow = Subscription & {
  package: PackageRow;
  scheduledPackage: PackageRow | null;
  periods: (SubscriptionPeriod & { payment: { simulated: boolean } })[];
  payments: Pick<Payment, "simulated" | "status">[];
};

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
    nextPeriod: row.payments[0] ? (row.payments[0].status === "succeeded" ? "paid" : "pending") : null,
    simulated: row.periods[0]?.payment.simulated ?? row.payments[0]?.simulated ?? false,
    checkoutUrl,
    createdAt: row.createdAt.toISOString(),
    canceledAt: iso(row.canceledAt),
    endReason: row.endReason,
  };
}

/** A payment's lines as a receipt lists them: the plan, then workspaces, then websites; used slots by name before free ones. */
const rank = (line: PaymentLine) => (line.feature === null ? 0 : line.feature === "workspaces" ? 1 : 2);
const byLine = (a: PaymentLine, b: PaymentLine) =>
  rank(a) - rank(b) || Number(a.workspaceName === null) - Number(b.workspaceName === null) || (a.workspaceName ?? "").localeCompare(b.workspaceName ?? "") || a.id.localeCompare(b.id);

/** How a payment is read for its views. */
export const PAYMENT_VIEW = {
  packageVersion: { select: { name: true } },
  period: { select: { startsAt: true, endsAt: true } },
  // A period paid ahead has no row until it starts: its dates follow the current one.
  subscription: { select: { status: true, periodEndsAt: true } },
  refunds: { select: { amount: true, status: true } },
  refundRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, createdAt: true } },
  lines: true,
} as const;

export type PaymentRow = Payment & {
  packageVersion: { name: unknown } | null;
  period: { startsAt: Date; endsAt: Date } | null;
  subscription: Pick<Subscription, "status" | "periodEndsAt"> | null;
  lines: PaymentLine[];
  refunds: { amount: number; status: Payment["status"] }[];
  refundRequests: Pick<RefundRequest, "id" | "status" | "createdAt">[];
};

/** The dates a payment's period covers: its period's, or for a renewal paid ahead, the ones it will cover. */
function periodDates(row: PaymentRow): { startsAt: Date; endsAt: Date } | null {
  if (row.period) return row.period;
  const ahead = row.kind === "charge" && row.purpose === "renewal" && row.status === "succeeded" && row.billingPeriod && row.subscription?.status === "active";
  return ahead ? paidAheadDates(row.subscription!.periodEndsAt, row.billingPeriod!) : null;
}

export function toPaymentDto(row: PaymentRow): PaymentDto {
  const request = row.refundRequests[0];
  const dates = periodDates(row);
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
    failureCode: row.failureCode,
    checkoutUrl: row.status === "pending" ? row.checkoutUrl : null,
    packageName: (row.packageVersion?.name as LocalizedTextDto | undefined) ?? null,
    addOn: row.addOnFeature && row.addOnQuantity ? { feature: row.addOnFeature as BoughtAddOnFeature, quantity: row.addOnQuantity, credits: row.addOnCredits } : null,
    lines: [...row.lines].sort(byLine).map((line) => ({ feature: line.feature, amount: line.amount, monthlyPrice: line.monthlyPrice, days: line.days, workspaceName: line.workspaceName })),
    period: row.billingPeriod,
    periodStartsAt: iso(dates?.startsAt ?? null),
    periodEndsAt: iso(dates?.endsAt ?? null),
    refundOfId: row.refundOfId,
    refunded: row.refunds.filter((r) => r.status === "succeeded").reduce((sum, r) => sum + r.amount, 0),
    refundRequest: request ? { id: request.id, status: request.status, createdAt: request.createdAt.toISOString() } : null,
  };
}

export function toAdminPaymentDto(row: PaymentRow): AdminPaymentDto {
  return { ...toPaymentDto(row), accountId: row.accountId, provider: row.provider, purpose: row.purpose };
}

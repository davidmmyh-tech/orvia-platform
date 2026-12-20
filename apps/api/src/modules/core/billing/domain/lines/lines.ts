import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { Payment, SubscriptionLine } from "@/generated/prisma/client";
import type { LineFeature } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { PaymentOutcome } from "@/infra/providers/payments/payment-provider.port";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { ADD_ON_SETTING_ID } from "../add-ons/add-on-rules";
import type { BuyLineDto, LineOfferDto, LinePurchaseDto, LinesDto, LineSlotDto, RenewalDto } from "../billing.dto";
import { LinesEvent } from "../billing.events";
import { LIVE_STATUSES, REGION_CURRENCY, regionOf } from "../billing-rules";
import { addOnsClosed, lineUnavailable, paymentFailed, sitesClosed } from "../errors";
import { failureOf, Payments } from "../payments/payments";
import { Subscriptions } from "../subscriptions";
import { daysLeftCharge, LINE_FEATURES, lineRefusal, parseLinePrices, slotUsers } from "./line-rules";

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Renewing lines (renewing-lines.md): the account's paid slots and what uses each, what one more
 * costs today, and buying one inside the paid period. Paid like an add-on, in the account's
 * region; the slot counts once the payment is confirmed (LinePurchases, through the subscription
 * service's one settle path).
 */
@Injectable()
export class Lines {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: Payments,
    private readonly subscriptions: Subscriptions,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Lines.name);
  }

  async list(accountId: string): Promise<LinesDto> {
    const [context, open, workspaces, preview] = await Promise.all([
      this.context(accountId),
      this.flags.isEnabled("add_ons"),
      this.prisma.workspace.findMany({ where: { accountId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, lockedAt: true, websiteOnAt: true, keepAtRenewal: true, websiteKeepAtRenewal: true } }),
      this.subscriptions.renewalPreview(accountId),
    ]);
    const stays = new Set(preview?.quote.stay);
    const sitesStay = new Set(preview?.quote.websitesStay);
    const renewal: RenewalDto | null = preview && {
      renewsAt: preview.renewsAt.toISOString(),
      period: preview.quote.period,
      planAmount: preview.quote.planAmount,
      currency: preview.quote.currency,
      total: preview.quote.total,
      lines: preview.quote.lines,
      workspaces: workspaces
        .filter((w) => !w.lockedAt)
        .map((w) => ({ id: w.id, name: w.name, keep: w.keepAtRenewal, stays: stays.has(w.id), websiteOn: w.websiteOnAt !== null, keepWebsite: w.websiteKeepAtRenewal, websiteStays: sitesStay.has(w.id) })),
      slots: preview.quote.slots,
    };
    const { plan, region, slots } = context;
    const slot = this.payments.slotAdapter(region);
    const limit = plan.limits.workspaces;
    // What the plan covers with no slot: its limit (with what staff gave) less the slots in it.
    const covered = { workspaces: limit.unlimited ? null : limit.max - plan.slots.workspaces, websites: plan.websitesCovered };
    const holders: Record<LineFeature, string[]> = {
      workspaces: workspaces.filter((w) => !w.lockedAt).map((w) => w.name),
      websites: workspaces
        .filter((w) => w.websiteOnAt)
        .sort((a, b) => a.websiteOnAt!.getTime() - b.websiteOnAt!.getTime())
        .map((w) => w.name),
    };
    return {
      region,
      open,
      paymentsOpen: slot != null,
      simulated: slot?.simulated ?? false,
      covered,
      offers: LINE_FEATURES.map((feature) => this.offer(feature, context)),
      slots: LINE_FEATURES.flatMap((feature) => {
        const mine = slots.filter((s) => s.feature === feature);
        const users = slotUsers(holders[feature], covered[feature] ?? 0, mine.length);
        return mine.map((row, i) => toSlotDto(row, users[i] ?? null));
      }),
      renewal,
      locked: workspaces.flatMap((w) => (w.lockedAt ? [{ id: w.id, name: w.name, lockedAt: w.lockedAt.toISOString() }] : [])),
    };
  }

  /**
   * Buys one slot for the days left of the paid period, at the region's monthly price now. With
   * the simulator the payment is confirmed in this request, so the slot counts at once; a real
   * provider answers `pending` with a checkout URL. The same `purchaseKey` again answers the same
   * purchase.
   */
  async buy(accountId: string, body: BuyLineDto): Promise<LinePurchaseDto> {
    const repeat = await this.prisma.payment.findUnique({ where: { accountId_purchaseKey: { accountId, purchaseKey: body.purchaseKey } } });
    if (repeat) return this.view(repeat);
    if (!(await this.flags.isEnabled("add_ons"))) throw addOnsClosed();
    if (body.feature === "websites" && !(await this.flags.isEnabled("sites"))) throw sitesClosed();

    const context = await this.context(accountId);
    const offer = this.offer(body.feature, context);
    if (offer.unavailable || !offer.charge || offer.monthlyPrice === null || !context.subscription) throw lineUnavailable(offer.unavailable ?? "not_sold");
    const { region } = context;
    const adapter = this.payments.adapter(region);
    const { amount, days } = offer.charge;
    const monthlyPrice = offer.monthlyPrice;
    const subscriptionId = context.subscription.id;

    let payment: Payment;
    try {
      payment = await this.prisma.$transaction((tx) =>
        this.payments.createCharge(tx, {
          accountId,
          purpose: "line",
          slot: region,
          provider: adapter,
          amount,
          currency: offer.currency,
          subscriptionId,
          // A slot bought now is free until a workspace uses it: the bill names it then.
          lines: [{ feature: body.feature, amount, monthlyPrice, days, workspaceName: null }],
          purchaseKey: body.purchaseKey,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        const again = await this.prisma.payment.findUnique({ where: { accountId_purchaseKey: { accountId, purchaseKey: body.purchaseKey } } });
        if (again) return this.view(again);
      }
      throw error;
    }
    this.logger.info({ event: LinesEvent.started, accountId, subscriptionId, paymentId: payment.id, feature: body.feature, days, amount, currency: offer.currency, slot: region, provider: adapter.name, simulated: adapter.simulated }, "Line purchase started");

    let outcome: PaymentOutcome;
    try {
      outcome = await adapter.createCheckout({ paymentId: payment.id, amount, currency: offer.currency as "EGP" | "USD", description: `Orvistra: 1 × ${body.feature}, ${days} day(s)` });
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.subscriptions.settleAndApply(payment.id, outcome);
    if (settled.status === "failed") throw paymentFailed();
    return this.view(settled, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /** What deciding an offer needs: the plan, the live subscription with its period and slots, and today's prices. */
  private async context(accountId: string) {
    const [account, setting, plan, subscription] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } }),
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID }, select: { linePrices: true } }),
      this.entitlements.plan(accountId),
      this.prisma.subscription.findFirst({
        where: { accountId, status: { in: [...LIVE_STATUSES] } },
        select: {
          id: true,
          status: true,
          cancelAtPeriodEnd: true,
          periods: { orderBy: { number: "desc" }, take: 1, select: { startsAt: true, endsAt: true, period: true } },
          lines: { where: { endedAt: null }, orderBy: [{ startedAt: "asc" }, { id: "asc" }] },
        },
      }),
    ]);
    const nextPeriodPaid = subscription ? (await this.payments.paidRenewal(subscription.id)) !== null : false;
    return { region: regionOf(account.billingCountry), prices: parseLinePrices(setting?.linePrices), plan, subscription: subscription && { ...subscription, nextPeriodPaid }, slots: plan.source === "subscription" ? (subscription?.lines ?? []) : [], now: this.clock.now() };
  }

  /** Whether the account can buy one more slot now, and what it costs for the days left. */
  private offer(feature: LineFeature, { region, prices, plan, subscription, now }: Awaited<ReturnType<Lines["context"]>>): LineOfferDto {
    const monthlyPrice = prices[feature][region];
    const period = subscription?.periods[0];
    const unavailable = lineRefusal(subscription, monthlyPrice, feature === "workspaces" && plan.limits.workspaces.unlimited) ?? (period ? null : "no_subscription");
    const charge = !unavailable && period && monthlyPrice !== null ? daysLeftCharge({ monthlyPrice, period: period.period, startsAt: period.startsAt, endsAt: period.endsAt, now }) : null;
    return { feature, monthlyPrice, currency: REGION_CURRENCY[region], charge, paidUntil: charge && period ? period.endsAt.toISOString() : null, unavailable };
  }

  private async view(payment: Payment, checkoutUrl: string | null = null): Promise<LinePurchaseDto> {
    const slot = await this.prisma.subscriptionLine.findFirst({ where: { paymentId: payment.id } });
    return { status: payment.status, paymentId: payment.id, slot: slot && toSlotDto(slot, null), checkoutUrl };
  }
}

const toSlotDto = (row: SubscriptionLine, usedBy: string | null): LineSlotDto => ({
  id: row.id,
  feature: row.feature,
  monthlyPrice: row.monthlyPrice,
  currency: row.currency,
  paidUntil: row.paidUntil.toISOString(),
  renews: row.renews,
  usedBy,
});

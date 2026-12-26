import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { Payment, SubscriptionLine } from "@/generated/prisma/client";

import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import type { PaymentOutcome } from "@/infra/providers/payments/payment-provider.port";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { ADD_ON_SETTING_ID } from "../add-ons/add-on-rules";
import type { BuyLinesDto, CreditBlocksDto, LineOfferDto, LinePurchaseDto, LinesDto, LineSlotDto, RenewalDto } from "../billing.dto";
import { LinesEvent } from "../billing.events";
import { CURRENCY, LIVE_STATUSES } from "../billing-rules";
import { byLine } from "../billing-views";
import { addOnsClosed, lineUnavailable, nothingToBuy, paymentFailed, sitesClosed } from "../errors";
import { failureOf, Payments } from "../payments/payments";
import { Subscriptions } from "../subscriptions";
import { creditRefusal, daysLeftCharge, LINE_TERMS_SELECT, lineRefusal, lineTerms, MAX_CREDIT_BLOCKS, SLOT_FEATURES, type SlotFeature, slotUsers } from "./line-rules";
import type { RenewalQuote } from "./renewal-quotes";

type AddedSlots = Record<SlotFeature, number>;
interface DueToday {
  total: number;
  /** The days charged; null when nothing is. */
  days: number | null;
  lines: { feature: SlotFeature; count: number; each: number; amount: number; monthlyPrice: number }[];
  currency: typeof CURRENCY;
  subscriptionId: string | null;
}
interface BillWorkspace {
  id: string;
  name: string;
  lockedAt: Date | null;
  websiteOnAt: Date | null;
  keepAtRenewal: boolean;
  websiteKeepAtRenewal: boolean;
}

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Renewing lines (renewing-lines.md): the account's paid slots and what uses each, what one more
 * costs today, and buying one inside the paid period. Paid like an add-on; the slot counts once the payment is confirmed (LinePurchases, through the subscription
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
      this.workspacesOf(accountId),
      this.subscriptions.renewalPreview(accountId),
    ]);
    const renewal = preview && (await this.asPaid(toRenewalDto(preview.renewsAt, preview.quote, workspaces), context.subscription?.nextPeriod ?? null));
    const { plan, slots } = context;
    const adapter = this.payments.active();
    const limit = plan.limits.workspaces;
    // What the plan covers with no slot: its limit (with what staff gave) less the slots in it.
    const covered = { workspaces: limit.unlimited ? null : limit.max - plan.slots.workspaces, websites: plan.websitesCovered };
    const holders: Record<SlotFeature, string[]> = {
      workspaces: workspaces.filter((w) => !w.lockedAt).map((w) => w.name),
      websites: workspaces
        .filter((w) => w.websiteOnAt)
        .sort((a, b) => a.websiteOnAt!.getTime() - b.websiteOnAt!.getTime())
        .map((w) => w.name),
    };
    return {
      open,
      paymentsOpen: adapter != null,
      simulated: adapter?.simulated ?? false,
      covered,
      offers: SLOT_FEATURES.map((feature) => this.offer(feature, context)),
      credits: await this.creditBlocks(context, preview?.quote.creditBlocks ?? null),
      slots: SLOT_FEATURES.flatMap((feature) => {
        const mine = slots.filter((s) => s.feature === feature);
        const users = slotUsers(holders[feature], covered[feature] ?? 0, mine.length);
        return mine.map((row, i) => toSlotDto(row, feature, users[i] ?? null));
      }),
      renewal,
      locked: workspaces.flatMap((w) => (w.lockedAt ? [{ id: w.id, name: w.name, lockedAt: w.lockedAt.toISOString() }] : [])),
    };
  }

  /** The account's workspaces as the bill reads them, oldest first. */
  workspacesOf(accountId: string): Promise<BillWorkspace[]> {
    return this.prisma.workspace.findMany({ where: { accountId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, lockedAt: true, websiteOnAt: true, keepAtRenewal: true, websiteKeepAtRenewal: true } });
  }

  /**
   * Once the next period's payment is opened, paid or waiting, its terms are that payment's:
   * today's prices and choices no longer say what it charges.
   */
  private async asPaid(renewal: RenewalDto, payment: Payment | null): Promise<RenewalDto> {
    if (!payment) return renewal;
    const rows = await this.prisma.paymentLine.findMany({ where: { paymentId: payment.id } });
    const lines = rows
      .filter((line) => line.feature !== null)
      .sort(byLine)
      .map(({ feature, amount, monthlyPrice, credits, days, workspaceName }) => ({ feature, amount, monthlyPrice, credits, days, workspaceName }));
    return { ...renewal, period: payment.billingPeriod ?? renewal.period, planAmount: rows.find((line) => line.feature === null)?.amount ?? payment.amount, total: payment.amount, lines };
  }

  /**
   * What slots added now cost: the days left of the paid period, each at its monthly price
   * (`buy` charges the same). Refused as buying them would be.
   */
  async quoteToday(accountId: string, add: AddedSlots): Promise<DueToday> {
    const asked = SLOT_FEATURES.filter((feature) => add[feature] > 0);
    if (!asked.length) return { total: 0, days: null, lines: [], currency: CURRENCY, subscriptionId: null };
    if (!(await this.flags.isEnabled("add_ons"))) throw addOnsClosed();
    if (add.websites > 0 && !(await this.flags.isEnabled("sites"))) throw sitesClosed();
    const context = await this.context(accountId);
    const lines = asked.map((feature) => {
      const offer = this.offer(feature, context);
      if (offer.unavailable || !offer.charge || offer.monthlyPrice === null || !context.subscription) throw lineUnavailable(offer.unavailable ?? "not_sold");
      return { feature, count: add[feature], each: offer.charge.amount, amount: offer.charge.amount * add[feature], days: offer.charge.days, monthlyPrice: offer.monthlyPrice };
    });
    return { total: lines.reduce((sum, line) => sum + line.amount, 0), days: lines[0]!.days, lines, currency: CURRENCY, subscriptionId: context.subscription!.id };
  }

  /**
   * Buys slots in one payment for the days left of the paid period, at their monthly prices now. With
   * the simulator the payment is confirmed in this request, so the slots count at once; a real
   * provider answers `pending` with a checkout URL. The same `purchaseKey` again answers the same
   * purchase.
   */
  async buy(accountId: string, body: BuyLinesDto): Promise<LinePurchaseDto> {
    const repeat = await this.prisma.payment.findUnique({ where: { accountId_purchaseKey: { accountId, purchaseKey: body.purchaseKey } } });
    if (repeat) return this.view(repeat);
    const due = await this.quoteToday(accountId, { workspaces: body.workspaces ?? 0, websites: body.websites ?? 0 });
    if (!due.subscriptionId) throw nothingToBuy();
    const adapter = this.payments.adapter();
    const { total: amount, days, subscriptionId } = due;

    let payment: Payment;
    try {
      payment = await this.prisma.$transaction((tx) =>
        this.payments.createCharge(tx, {
          accountId,
          purpose: "line",
          provider: adapter,
          amount,
          currency: due.currency,
          subscriptionId,
          // A slot bought now is free until a workspace uses it: the bill names it then.
          lines: due.lines.flatMap(({ feature, count, each, monthlyPrice }) => Array.from({ length: count }, () => ({ feature, amount: each, monthlyPrice, credits: null, days, workspaceName: null }))),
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
    this.logger.info({ event: LinesEvent.started, accountId, subscriptionId, paymentId: payment.id, slots: due.lines.map(({ feature, count }) => ({ feature, count })), days, amount, currency: due.currency, provider: adapter.name, simulated: adapter.simulated }, "Line purchase started");

    let outcome: PaymentOutcome;
    try {
      outcome = await this.payments.checkout(adapter, payment, `Orvistra: ${due.lines.map(({ feature, count }) => `${count} × ${feature}`).join(", ")}, ${days} day(s)`);
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.subscriptions.settleAndApply(payment.id, outcome);
    if (settled.status === "failed") throw paymentFailed();
    return this.view(settled, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /**
   * The plan's extra monthly credits: what it has now, what its next period has, and whether that
   * can still be changed. Once the next period's payment is opened its number is that payment's.
   * Null with no paying plan: the free account is offered none.
   */
  private async creditBlocks({ plan, subscription, slots }: Awaited<ReturnType<Lines["context"]>>, renewal: RenewalQuote["creditBlocks"] | null): Promise<CreditBlocksDto | null> {
    if (!subscription || plan.source !== "subscription") return null;
    const { nextPeriod } = subscription;
    const fixed = nextPeriod && (await this.prisma.paymentLine.count({ where: { paymentId: nextPeriod.id, feature: "aiCredits" } }));
    return {
      now: { blocks: slots.filter((slot) => slot.feature === "aiCredits").length, credits: plan.extraCredits },
      next: fixed ?? renewal?.renewing ?? 0,
      offer: renewal?.unlimited ? null : (renewal?.offer ?? null),
      max: MAX_CREDIT_BLOCKS,
      unavailable: creditRefusal(subscription, renewal?.offer?.monthlyPrice ?? null, { unlimited: renewal?.unlimited ?? false, paymentWaiting: nextPeriod?.status === "pending" }),
    };
  }

  /** What deciding an offer needs: the plan, the live subscription with its period and slots, and today's prices. */
  private async context(accountId: string) {
    const [setting, plan, subscription] = await Promise.all([
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID }, select: LINE_TERMS_SELECT }),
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
    // The next period's payment: paid, else waiting for its provider.
    const nextPeriod = subscription && ((await this.payments.paidRenewal(subscription.id)) ?? (await this.payments.pendingRenewal(subscription.id)));
    return { prices: lineTerms(setting).prices, plan, subscription: subscription && { ...subscription, nextPeriod, nextPeriodPaid: nextPeriod?.status === "succeeded" }, slots: plan.source === "subscription" ? (subscription?.lines ?? []) : [], now: this.clock.now() };
  }

  /** Whether the account can buy one more slot now, and what it costs for the days left. */
  private offer(feature: SlotFeature, { prices, plan, subscription, now }: Awaited<ReturnType<Lines["context"]>>): LineOfferDto {
    const monthlyPrice = prices[feature];
    const period = subscription?.periods[0];
    const unavailable = lineRefusal(subscription, monthlyPrice, feature === "workspaces" && plan.limits.workspaces.unlimited) ?? (period ? null : "no_subscription");
    const charge = !unavailable && period && monthlyPrice !== null ? daysLeftCharge({ monthlyPrice, period: period.period, startsAt: period.startsAt, endsAt: period.endsAt, now }) : null;
    return { feature, monthlyPrice, currency: CURRENCY, charge, paidUntil: charge && period ? period.endsAt.toISOString() : null, unavailable };
  }

  private async view(payment: Payment, checkoutUrl: string | null = null): Promise<LinePurchaseDto> {
    const bought = await this.prisma.subscriptionLine.findMany({ where: { paymentId: payment.id }, orderBy: [{ feature: "asc" }, { id: "asc" }] });
    return { status: payment.status, paymentId: payment.id, slots: bought.flatMap((slot) => (slot.feature === "aiCredits" ? [] : [toSlotDto(slot, slot.feature, null)])), checkoutUrl };
  }
}

/** A renewal quote as the owner reads it, with every workspace in use and whether it keeps its place. */
export function toRenewalDto(renewsAt: Date, quote: RenewalQuote, workspaces: readonly BillWorkspace[]): RenewalDto {
  const stays = new Set(quote.stay);
  const sitesStay = new Set(quote.websitesStay);
  return {
    renewsAt: renewsAt.toISOString(),
    period: quote.period,
    planAmount: quote.planAmount,
    currency: quote.currency,
    total: quote.total,
    lines: quote.lines,
    workspaces: workspaces
      .filter((w) => !w.lockedAt)
      .map((w) => ({ id: w.id, name: w.name, keep: w.keepAtRenewal, stays: stays.has(w.id), websiteOn: w.websiteOnAt !== null, keepWebsite: w.websiteKeepAtRenewal, websiteStays: sitesStay.has(w.id) })),
    slots: quote.slots,
  };
}

const toSlotDto = (row: SubscriptionLine, feature: SlotFeature, usedBy: string | null): LineSlotDto => ({
  id: row.id,
  feature,
  monthlyPrice: row.monthlyPrice,
  currency: row.currency,
  paidUntil: row.paidUntil.toISOString(),
  renews: row.renews,
  usedBy,
});

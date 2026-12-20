import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { Payment, PackageVersion, Subscription } from "@/generated/prisma/client";
import type { BillingPeriod, Currency, PriceRegion, SubscriptionEndReason, SubscriptionStatus } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import type { PaymentOutcome } from "@/infra/providers/payments/payment-provider.port";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { BillingMail, localized } from "./billing-mail";
import { LinesEvent, SubscriptionsEvent } from "./billing.events";
import type { ScheduleChangeDto, StartSubscriptionDto, SubscriptionChoiceDto, SubscriptionDto, SubscriptionQuoteDto, SubscriptionStateDto } from "./billing.dto";
import { canMove, LIVE_STATUSES, NOTICE_BEFORE_MS, nextRetryAt, PENDING_LIMIT_MS, periodEnd, REGION_CURRENCY, regionOf, sameTerms, type Transition, TRANSITIONS } from "./billing-rules";
import { SUBSCRIPTION_VIEW, type SubscriptionRow, toSubscriptionDto } from "./billing-views";
import { addOnsClosed, sitesClosed, cardRegionMismatch, lineUnavailable, notFound, packageUnavailable, paymentFailed, subscriptionExists, subscriptionsClosed, subscriptionStateInvalid } from "./errors";
import { Credits, Trials } from "@/modules/core/entitlements/entitlements.module";
import { AddOnPurchases } from "./add-ons/add-on-purchases";
import { LinePurchases } from "./lines/line-purchases";
import { LineUses } from "./lines/line-uses";
import { type FirstQuote, type RenewalQuote, RenewalQuotes, type RenewalTerms } from "./lines/renewal-quotes";
import { failureOf, Payments } from "./payments/payments";

type Tx = Prisma.TransactionClient;

/** What a period would be bought at: the package's current version and its price in a region. */
interface Offer {
  packageId: string;
  version: PackageVersion;
  period: BillingPeriod;
  region: PriceRegion;
  amount: number;
  currency: Currency;
}

/** An offer as the renewal quote reads it. */
const termsOf = (offer: Offer): RenewalTerms => ({ limits: offer.version.limits, websitesCovered: offer.version.websitesCovered, period: offer.period, region: offer.region, amount: offer.amount, currency: offer.currency });

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Subscriptions (subscriptions-and-payments.md). The only code that changes a subscription's
 * status: each move goes through `move`, which checks the transition table and refuses
 * (`subscription_state_invalid`) rather than ignores. A payment changes a subscription only once,
 * through `settleAndApply`, whoever learns of it first (the request, an event or a job).
 */
@Injectable()
export class Subscriptions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: Payments,
    private readonly mail: BillingMail,
    private readonly flags: FeatureFlags,
    private readonly clock: Clock,
    private readonly counters: DailyCounters,
    private readonly trials: Trials,
    private readonly credits: Credits,
    private readonly addOns: AddOnPurchases,
    private readonly lines: LinePurchases,
    private readonly quotes: RenewalQuotes,
    private readonly uses: LineUses,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Subscriptions.name);
  }

  // ---- Reading ----

  /** The live subscription, else the last that ended, with the account's region now. */
  async state(accountId: string): Promise<SubscriptionStateDto> {
    const [account, row, open] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } }),
      this.latest(accountId),
      this.flags.isEnabled("customer_subscriptions"),
    ]);
    const region = regionOf(account.billingCountry);
    const slot = this.payments.slotAdapter(region);
    return { subscription: row ? toSubscriptionDto(row) : null, region, subscriptionsOpen: open, paymentsOpen: slot != null, simulated: slot?.simulated ?? false };
  }

  async latest(accountId: string): Promise<SubscriptionRow | null> {
    const live = await this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } }, include: SUBSCRIPTION_VIEW });
    return live ?? this.prisma.subscription.findFirst({ where: { accountId }, orderBy: { createdAt: "desc" }, include: SUBSCRIPTION_VIEW });
  }

  /**
   * The next renewal as it stands (renewing-lines.md): what it charges and who keeps their place.
   * Null when none is coming: no active subscription, one set to end, or a package that ended.
   */
  async renewalPreview(accountId: string): Promise<{ renewsAt: Date; quote: RenewalQuote } | null> {
    const sub = await this.prisma.subscription.findFirst({ where: { accountId, status: "active", cancelAtPeriodEnd: false } });
    if (!sub?.periodEndsAt) return null;
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } });
    const offer = await this.renewalOffer(sub, regionOf(account.billingCountry));
    return offer ? { renewsAt: sub.periodEndsAt, quote: await this.quotes.quote(sub, termsOf(offer)) } : null;
  }

  private async view(id: string, checkoutUrl: string | null = null): Promise<SubscriptionDto> {
    return toSubscriptionDto(await this.prisma.subscription.findUniqueOrThrow({ where: { id }, include: SUBSCRIPTION_VIEW }), checkoutUrl);
  }

  // ---- The owner's actions ----

  /**
   * Starts a subscription and pays its first period. With the simulator the payment is confirmed
   * in this request, so the answer is `active`; a real provider answers `pending_payment` with a
   * checkout URL. The region, price and slot come from the account, never the browser.
   */
  async start(accountId: string, body: StartSubscriptionDto): Promise<SubscriptionDto> {
    const repeat = await this.prisma.subscription.findUnique({ where: { accountId_startKey: { accountId, startKey: body.startKey } }, select: { id: true } });
    if (repeat) return this.view(repeat.id);
    if (!(await this.flags.isEnabled("customer_subscriptions"))) throw subscriptionsClosed();
    if ((await this.prisma.subscription.count({ where: { accountId, status: { in: [...LIVE_STATUSES] } } })) > 0) throw subscriptionExists();

    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } });
    const region = regionOf(account.billingCountry);
    const offer = await this.offer(body.packageId, body.period, region);
    if (!offer) throw packageUnavailable();
    // The plan and the slots bought with it, in one payment (renewing-lines.md).
    const quote = await this.firstQuote(accountId, offer, body);
    const lines = quote.lines.length ? [{ feature: null, amount: offer.amount, monthlyPrice: null, days: null, workspaceName: null }, ...quote.lines] : undefined;
    const adapter = this.payments.adapter(region);

    let created: { subscriptionId: string; payment: Payment };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const now = this.clock.now();
        const sub = await tx.subscription.create({ data: { accountId, status: "pending_payment", packageId: offer.packageId, period: offer.period, startKey: body.startKey, createdAt: now } });
        const payment = await this.payments.createCharge(tx, { accountId, subscriptionId: sub.id, purpose: "subscription_start", slot: region, provider: adapter, amount: quote.total, currency: offer.currency, packageVersionId: offer.version.id, billingPeriod: offer.period, lines });
        // Who stays when there is not room for all: read when the payment is confirmed, whoever learns of it.
        const kept = body.keepWorkspaceIds;
        await tx.workspace.updateMany({ where: { accountId }, data: { keepAtRenewal: true } });
        if (kept) await tx.workspace.updateMany({ where: { accountId, id: { notIn: kept } }, data: { keepAtRenewal: false } });
        return { subscriptionId: sub.id, payment };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const again = await this.prisma.subscription.findUnique({ where: { accountId_startKey: { accountId, startKey: body.startKey } }, select: { id: true } });
        if (again) return this.view(again.id);
        throw subscriptionExists();
      }
      throw error;
    }
    this.logger.info({ event: SubscriptionsEvent.started, accountId, subscriptionId: created.subscriptionId, paymentId: created.payment.id, slot: region, provider: adapter.name, simulated: adapter.simulated }, "Subscription started");

    let outcome: PaymentOutcome;
    try {
      outcome = await adapter.createCheckout({ paymentId: created.payment.id, amount: quote.total, currency: offer.currency as "EGP" | "USD", description: this.description(offer), saveCard: true });
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.settleAndApply(created.payment.id, outcome);
    if (settled.status === "failed") throw settled.failureCode === "card_region_mismatch" ? cardRegionMismatch() : paymentFailed();
    return this.view(created.subscriptionId, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /** What a first purchase would charge and who would keep their place, before anything is paid. */
  async quote(accountId: string, body: SubscriptionChoiceDto): Promise<SubscriptionQuoteDto> {
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } });
    const offer = await this.offer(body.packageId, body.period, regionOf(account.billingCountry));
    if (!offer) throw packageUnavailable();
    const linesOpen = await this.flags.isEnabled("add_ons");
    const quote = await this.firstQuote(accountId, offer, linesOpen ? body : { ...body, lines: undefined }, linesOpen);
    return { period: quote.period, planAmount: quote.planAmount, currency: quote.currency, total: quote.total, lines: quote.lines, linesOpen, offers: quote.offers, covered: quote.covered, slotsToKeepAll: quote.slotsToKeepAll, workspaces: quote.workspaces };
  }

  /** A first purchase's quote, refused when it asks for what cannot be bought. */
  private async firstQuote(accountId: string, offer: Offer, body: SubscriptionChoiceDto, linesOpen?: boolean): Promise<FirstQuote> {
    const ask = { workspaces: body.lines?.workspaces ?? 0, websites: body.lines?.websites ?? 0 };
    const asked = ask.workspaces + ask.websites > 0;
    if (asked && !(linesOpen ?? (await this.flags.isEnabled("add_ons")))) throw addOnsClosed();
    if (ask.websites > 0 && !(await this.flags.isEnabled("sites"))) throw sitesClosed();
    const quote = await this.quotes.first(accountId, termsOf(offer), ask, body.keepWorkspaceIds);
    const refused = quote.offers.find((each) => each.unavailable && ask[each.feature] > 0);
    if (refused) throw lineUnavailable(refused.unavailable!);
    if (quote.unknownWorkspace) throw notFound("No such workspace in use");
    return quote;
  }

  /** The package and period to renew into, from the next renewal. Replaces any earlier change. */
  async scheduleChange(accountId: string, actorId: string, body: ScheduleChangeDto): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } });
    if (!(await this.offer(body.packageId, body.period, regionOf(account.billingCountry)))) throw packageUnavailable();
    if (sub.cancelAtPeriodEnd) throw subscriptionStateInvalid("Resume the subscription before changing it");
    const same = body.packageId === sub.packageId && body.period === sub.period;
    await this.prisma.$transaction((tx) =>
      this.move(tx, sub, "scheduleChange", same ? { scheduledPackageId: null, scheduledPeriod: null, noticeSentFor: null } : { scheduledPackageId: body.packageId, scheduledPeriod: body.period, noticeSentFor: null }),
    );
    this.logger.info({ event: SubscriptionsEvent.changeScheduled, accountId, subscriptionId: sub.id, actorId, packageId: body.packageId, period: body.period }, "Subscription change scheduled");
    return this.view(sub.id);
  }

  async clearScheduledChange(accountId: string, actorId: string): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    await this.prisma.$transaction((tx) => this.move(tx, sub, "scheduleChange", { scheduledPackageId: null, scheduledPeriod: null, noticeSentFor: null }));
    this.logger.info({ event: SubscriptionsEvent.changeCleared, accountId, subscriptionId: sub.id, actorId }, "Scheduled change cleared");
    return this.view(sub.id);
  }

  /** Ends the subscription when its paid period ends. Clears any scheduled change. */
  async cancel(accountId: string, actorId: string): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    await this.prisma.$transaction((tx) => this.move(tx, sub, "cancelAtPeriodEnd", { cancelAtPeriodEnd: true, scheduledPackageId: null, scheduledPeriod: null }));
    this.logger.info({ event: SubscriptionsEvent.cancelAtPeriodEnd, accountId, subscriptionId: sub.id, actorId }, "Subscription set to end at period end");
    return this.view(sub.id);
  }

  async resume(accountId: string, actorId: string): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    if (!sub.cancelAtPeriodEnd) throw subscriptionStateInvalid("The subscription is not ending");
    await this.prisma.$transaction((tx) => this.move(tx, sub, "resume", { cancelAtPeriodEnd: false }));
    this.logger.info({ event: SubscriptionsEvent.resumed, accountId, subscriptionId: sub.id, actorId }, "Subscription resumed");
    return this.view(sub.id);
  }

  private async live(accountId: string) {
    const sub = await this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } } });
    if (!sub) throw notFound("No live subscription");
    return sub;
  }

  // ---- Payments into subscriptions ----

  /**
   * Records a payment's outcome and, if this call settled it, moves its subscription. Safe to call
   * from the request, an event and a job at once: the payment settles once. A first payment's card
   * must fit its region.
   */
  async settleAndApply(paymentId: string, outcome: PaymentOutcome): Promise<Payment> {
    const current = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, select: { purpose: true } });
    // A card paying for the first time (a first period, or an add-on) must fit the region.
    const { payment, changed } = await this.payments.settle(paymentId, outcome, { checkCard: current.purpose !== "renewal" });
    if (changed) await this.afterPayment(payment);
    return payment;
  }

  private async afterPayment(payment: Payment): Promise<void> {
    if (payment.kind === "charge" && payment.purpose === "add_on") {
      await this.addOns.afterPayment(payment);
      return;
    }
    // A line bought inside a period adds its slot; it never starts a period.
    if (payment.kind === "charge" && payment.purpose === "line") {
      await this.lines.afterPayment(payment);
      return;
    }
    if (payment.kind !== "charge" || !payment.subscriptionId) return;
    const sub = await this.prisma.subscription.findUnique({ where: { id: payment.subscriptionId } });
    if (!sub) return;
    if (payment.status === "succeeded") {
      await this.startPeriod(sub, payment);
      return;
    }
    if (payment.status !== "failed") return;
    if (payment.purpose === "subscription_start") {
      await this.end(sub, "firstPaymentFailed", "payment_failed");
    } else {
      await this.renewalFailed(sub);
    }
  }

  /** A paid charge starts its period, with the terms it was bought at copied onto it. */
  private async startPeriod(sub: { id: string; status: SubscriptionStatus; accountId: string; periodEndsAt: Date | null }, payment: Payment): Promise<void> {
    const first = payment.purpose === "subscription_start";
    const version = await this.prisma.packageVersion.findUniqueOrThrow({ where: { id: payment.packageVersionId! } });
    const startsAt = first ? (payment.settledAt ?? this.clock.now()) : sub.periodEndsAt!;
    const endsAt = periodEnd(startsAt, payment.billingPeriod!);
    let slots = { renewed: 0, ended: 0 };
    await this.prisma.$transaction(async (tx) => {
      // A payment that also charged slots says what the plan itself cost: the period keeps that.
      const planLine = await tx.paymentLine.findFirst({ where: { paymentId: payment.id, feature: null }, select: { amount: true } });
      const last = await tx.subscriptionPeriod.findFirst({ where: { subscriptionId: sub.id }, orderBy: { number: "desc" }, select: { number: true } });
      await tx.subscriptionPeriod.create({
        data: {
          subscriptionId: sub.id,
          number: (last?.number ?? 0) + 1,
          startsAt,
          endsAt,
          packageVersionId: version.id,
          period: payment.billingPeriod!,
          region: payment.slot,
          currency: payment.currency,
          amount: planLine?.amount ?? payment.amount,
          name: version.name as Prisma.InputJsonValue,
          limits: version.limits as Prisma.InputJsonValue,
          rolloverEnabled: version.rolloverEnabled,
          rolloverCap: version.rolloverCap,
          websitesCovered: version.websitesCovered,
          includesMarketing: version.includesMarketing,
          paymentId: payment.id,
        },
      });
      const common = { periodEndsAt: endsAt, packageId: version.packageId, period: payment.billingPeriod!, retries: 0, nextRetryAt: null, noticeSentFor: null };
      if (first) {
        await this.move(tx, sub, "activate", { ...common, activatedAt: this.clock.now() });
        // The first confirmed payment ends the trial; unused days are not carried over. The plan's
        // monthly credits start now, reset on this day of the month (add-ons-and-credits.md).
        await this.trials.replace(tx, sub.accountId);
        await this.credits.startCycle(tx, sub.accountId, this.clock.now());
        // Slots bought with the plan start with it.
        slots.renewed = await this.lines.begin(tx, sub.id, payment, endsAt);
      } else {
        await this.move(tx, sub, "renew", { ...common, scheduledPackageId: null, scheduledPeriod: null });
        // The slots it charged for go on; the rest end with the period that just closed.
        slots = await this.lines.renew(tx, sub.id, payment, endsAt);
      }
    });
    if (first && slots.renewed) this.logger.info({ event: LinesEvent.bought, accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, slots: slots.renewed }, "Slots bought with the plan");
    if (!first && (slots.renewed || slots.ended)) this.logger.info({ event: LinesEvent.renewed, accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, ...slots }, "Slots renewed with the plan");
    // Whatever the period does not make room for is locked or switched off; nothing is deleted. A
    // first purchase too: a trial may have held more workspaces than the plan and its slots cover.
    // A plan that starts also brings back what was locked while there was none, up to its room.
    await this.uses.settle(sub.accountId, { newPeriod: true, restore: first });
    const fields = { accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, slot: payment.slot, simulated: payment.simulated };
    if (first) {
      this.logger.info({ event: SubscriptionsEvent.activated, ...fields }, "Subscription active");
    } else {
      this.logger.info({ event: SubscriptionsEvent.renewed, ...fields }, "Subscription renewed");
    }
    await this.mail.toOwner(sub.accountId, `${first ? "subscription-started" : "payment-received"}-${payment.id}`, (owner) => ({
      template: first ? "subscription_started" : "payment_received",
      to: owner.email,
      locale: owner.locale,
      params: {
        name: owner.name,
        packageName: localized(version.name, owner.locale),
        period: payment.billingPeriod!,
        amount: payment.amount,
        currency: payment.currency,
        receiptNumber: payment.receiptNumber ?? "",
        endsOn: endsAt.toISOString(),
        test: payment.simulated,
        link: this.mail.links.receipt(sub.accountId, payment.id),
      },
    }));
  }

  /** A renewal charge failed (or could not be tried): retry on the next retry day, or end after the last. */
  private async renewalFailed(sub: { id: string; status: SubscriptionStatus; accountId: string; packageId: string; periodEndsAt: Date | null; retries: number }): Promise<void> {
    const triedBefore = sub.status === "active" ? 0 : sub.retries;
    const retryAt = nextRetryAt(sub.periodEndsAt ?? this.clock.now(), triedBefore);
    const name = await this.packageName(sub.packageId);
    if (retryAt) {
      await this.prisma.$transaction((tx) => this.move(tx, sub, "renewalFailed", { retries: triedBefore + 1, nextRetryAt: retryAt }));
      this.logger.warn({ event: SubscriptionsEvent.pastDue, accountId: sub.accountId, subscriptionId: sub.id, retries: triedBefore + 1 }, "Renewal failed; retrying later");
    } else {
      await this.prisma.$transaction((tx) => this.move(tx, sub, "retriesExhausted", { canceledAt: this.clock.now(), endReason: "renewal_failed", nextRetryAt: null }));
      this.logger.warn({ event: SubscriptionsEvent.canceled, accountId: sub.accountId, subscriptionId: sub.id, reason: "renewal_failed" }, "Subscription canceled");
    }
    await this.mail.toOwner(sub.accountId, `payment-failed-${sub.id}-${triedBefore}`, (owner) => ({
      template: "payment_failed",
      to: owner.email,
      locale: owner.locale,
      params: { name: owner.name, packageName: localized(name, owner.locale), retryOn: retryAt?.toISOString() ?? null, link: this.mail.links.billing(sub.accountId) },
    }));
  }

  /**
   * Cancels a live subscription at once: a refund, a lost chargeback or the account's deletion.
   * No refund of the unused part. Does nothing when nothing is live.
   */
  async cancelNow(subscriptionId: string, reason: Extract<SubscriptionEndReason, "refunded" | "chargeback" | "account_deleted">): Promise<boolean> {
    const sub = await this.prisma.subscription.findUnique({ where: { id: subscriptionId } });
    if (!sub || !canMove("cancelNow", sub.status)) return false;
    await this.end(sub, "cancelNow", reason, reason !== "account_deleted");
    return true;
  }

  /** The account is being deleted: its live subscription ends now, without a refund. */
  async cancelForDeletion(accountId: string): Promise<void> {
    const sub = await this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } }, select: { id: true } });
    if (sub) await this.cancelNow(sub.id, "account_deleted");
  }

  private async end(sub: { id: string; status: SubscriptionStatus; accountId: string; packageId: string }, transition: Transition, reason: SubscriptionEndReason, email = reason !== "payment_failed"): Promise<void> {
    await this.prisma.$transaction((tx) => this.move(tx, sub, transition, { canceledAt: this.clock.now(), endReason: reason, nextRetryAt: null, cancelAtPeriodEnd: false, scheduledPackageId: null, scheduledPeriod: null }));
    this.logger.info({ event: SubscriptionsEvent.canceled, accountId: sub.accountId, subscriptionId: sub.id, reason }, "Subscription canceled");
    // With no plan one workspace stays in use; the others are locked until a plan returns.
    await this.uses.settle(sub.accountId);
    if (!email) return;
    const name = await this.packageName(sub.packageId);
    await this.mail.toOwner(sub.accountId, `subscription-canceled-${sub.id}`, (owner) => ({
      template: "subscription_canceled",
      to: owner.email,
      locale: owner.locale,
      params: { name: owner.name, packageName: localized(name, owner.locale), reason, link: this.mail.links.billing(sub.accountId) },
    }));
  }

  /** Moves a subscription along one transition, or refuses. Guarded by the state it was read in. */
  private async move(tx: Tx, sub: { id: string; status: SubscriptionStatus }, transition: Transition, data: Prisma.SubscriptionUpdateManyMutationInput & { packageId?: string; scheduledPackageId?: string | null }): Promise<void> {
    if (!canMove(transition, sub.status)) throw subscriptionStateInvalid();
    const rule = TRANSITIONS[transition];
    const { count } = await tx.subscription.updateMany({ where: { id: sub.id, status: sub.status }, data: { ...data, status: rule.to } });
    if (count === 0) throw subscriptionStateInvalid("The subscription changed meanwhile");
    // Its paid slots end with it (renewing-lines.md); nothing is deleted.
    if (rule.to === "canceled") await tx.subscriptionLine.updateMany({ where: { subscriptionId: sub.id, endedAt: null }, data: { endedAt: this.clock.now() } });
  }

  // ---- Jobs ----

  /**
   * The renewal job (Renewals): ends or renews every period that ended, retries past-due ones on
   * their days, cancels first payments not confirmed in 24 hours, and sends 7-day notices. One
   * subscription failing never stops the others.
   */
  async runRenewals(): Promise<{ renewed: number; failed: number; ended: number; errors: number }> {
    const now = this.clock.now();
    const summary = { renewed: 0, failed: 0, ended: 0, errors: 0 };
    const due = await this.prisma.subscription.findMany({
      where: { OR: [{ status: "active", periodEndsAt: { lte: now } }, { status: "past_due", nextRetryAt: { lte: now } }] },
      orderBy: { periodEndsAt: "asc" },
    });
    for (const sub of due) {
      try {
        const result = await this.renewOne(sub);
        if (result) summary[result] += 1;
      } catch (err) {
        summary.errors += 1;
        this.logger.error({ event: SubscriptionsEvent.renewalFailed, subscriptionId: sub.id, err }, "Renewing a subscription failed");
      }
    }

    const stale = await this.prisma.payment.findMany({ where: { status: "pending", purpose: { in: ["subscription_start", "add_on", "line"] }, createdAt: { lte: new Date(now.getTime() - PENDING_LIMIT_MS) } }, select: { id: true } });
    for (const payment of stale) {
      await this.settleAndApply(payment.id, { status: "failed", providerPaymentId: "", failureCode: "not_confirmed" }).catch((err: unknown) => {
        summary.errors += 1;
        this.logger.error({ event: SubscriptionsEvent.renewalFailed, paymentId: payment.id, err }, "Expiring a pending payment failed");
      });
    }

    const notices = await this.sendNotices(now);
    // Trials end by the clock: accounts left with no plan keep one workspace in use.
    const noPlan = await this.uses.settleWithoutPlan();
    summary.errors += noPlan.errors;
    this.logger.info({ event: SubscriptionsEvent.renewalsRan, due: due.length, ...summary, expired: stale.length, notices, lockedWithoutPlan: noPlan.locked }, "Renewal job ran");
    await this.counters.markRun("renewals_ran");
    return summary;
  }

  private async renewOne(sub: Subscription): Promise<"renewed" | "failed" | "ended" | null> {
    if (sub.status === "active" && sub.cancelAtPeriodEnd) {
      await this.end(sub, "endAtPeriodEnd", "canceled_by_owner");
      return "ended";
    }
    // A renewal charge still pending: its event or the reconciliation job settles it.
    if ((await this.prisma.payment.count({ where: { subscriptionId: sub.id, purpose: "renewal", status: "pending" } })) > 0) return null;

    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: sub.accountId }, select: { billingCountry: true } });
    const region = regionOf(account.billingCountry);
    const offer = await this.renewalOffer(sub, region);
    if (!offer) {
      if (sub.status === "active") {
        await this.end(sub, "endAtPeriodEnd", "package_ended");
      } else {
        await this.end(sub, "cancelNow", "package_ended");
      }
      return "ended";
    }

    const adapter = this.tryAdapter(region);
    const card = await this.prisma.savedCard.findUnique({ where: { accountId_slot: { accountId: sub.accountId, slot: region } } });
    if (!adapter || !card || card.provider !== adapter.name) {
      await this.renewalFailed(sub);
      return "failed";
    }
    // One payment for the plan and every slot that renews (renewing-lines.md). What it charged is
    // written with it, line by line, so the paid renewal carries exactly those slots forward.
    const quote = await this.quotes.quote(sub, termsOf(offer));
    const lines = quote.lines.length ? [{ feature: null, amount: offer.amount, monthlyPrice: null, days: null, workspaceName: null }, ...quote.lines] : undefined;
    const payment = await this.prisma.$transaction((tx) =>
      this.payments.createCharge(tx, { accountId: sub.accountId, subscriptionId: sub.id, purpose: "renewal", slot: region, provider: adapter, amount: quote.total, currency: offer.currency, packageVersionId: offer.version.id, billingPeriod: offer.period, lines }),
    );
    let outcome: PaymentOutcome;
    try {
      outcome = await adapter.chargeSavedPaymentMethod(card.token, { paymentId: payment.id, amount: quote.total, currency: offer.currency as "EGP" | "USD", description: this.description(offer), saveCard: false });
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.settleAndApply(payment.id, outcome);
    return settled.status === "succeeded" ? "renewed" : settled.status === "failed" ? "failed" : null;
  }

  private tryAdapter(region: PriceRegion) {
    try {
      return this.payments.adapter(region);
    } catch {
      return null;
    }
  }

  /**
   * Tells the owner 7 days ahead when a renewal changes price or limits, or will not happen; and
   * before every renewal that charges a slot, with the list: the plan, each slot with its
   * workspace's name, and the total. Once per period.
   */
  private async sendNotices(now: Date): Promise<number> {
    const soon = await this.prisma.subscription.findMany({
      where: { status: "active", cancelAtPeriodEnd: false, periodEndsAt: { gt: now, lte: new Date(now.getTime() + NOTICE_BEFORE_MS) } },
      include: { periods: { orderBy: { number: "desc" }, take: 1 }, account: { select: { billingCountry: true } } },
    });
    let sent = 0;
    for (const sub of soon) {
      const current = sub.periods[0];
      if (!current || sub.noticeSentFor === current.number) continue;
      const offer = await this.renewalOffer(sub, regionOf(sub.account.billingCountry));
      const quote = offer && (await this.quotes.quote(sub, termsOf(offer)));
      if (offer && quote?.lines.length) {
        await this.mail.toOwner(sub.accountId, `renewal-notice-${sub.id}-${current.number}`, (owner) => ({
          template: "renewal_lines",
          to: owner.email,
          locale: owner.locale,
          params: {
            name: owner.name,
            packageName: localized(offer.version.name, owner.locale),
            period: offer.period,
            renewsOn: sub.periodEndsAt!.toISOString(),
            planAmount: offer.amount,
            lines: quote.lines.map((line) => ({ feature: line.feature, workspaceName: line.workspaceName, amount: line.amount })),
            locking: quote.leave.length,
            total: quote.total,
            currency: offer.currency,
            link: this.mail.links.billing(sub.accountId),
          },
        }));
        sent += 1;
        this.logger.info({ event: SubscriptionsEvent.noticeSent, subscriptionId: sub.id, ending: false, lines: quote.lines.length }, "Renewal notice sent");
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { noticeSentFor: current.number } });
        continue;
      }
      const changes = offer && !sameTerms(current, { amount: offer.amount, currency: offer.currency, limits: offer.version.limits, rolloverEnabled: offer.version.rolloverEnabled, rolloverCap: offer.version.rolloverCap });
      if (!offer || changes) {
        await this.mail.toOwner(sub.accountId, `renewal-notice-${sub.id}-${current.number}`, (owner) =>
          offer
            ? {
                template: "renewal_changing",
                to: owner.email,
                locale: owner.locale,
                params: { name: owner.name, packageName: localized(offer.version.name, owner.locale), period: offer.period, renewsOn: sub.periodEndsAt!.toISOString(), amount: offer.amount, currency: offer.currency, link: this.mail.links.billing(sub.accountId) },
              }
            : { template: "subscription_ending", to: owner.email, locale: owner.locale, params: { name: owner.name, packageName: localized(current.name, owner.locale), endsOn: sub.periodEndsAt!.toISOString(), link: this.mail.links.billing(sub.accountId) } },
        );
        sent += 1;
        this.logger.info({ event: SubscriptionsEvent.noticeSent, subscriptionId: sub.id, ending: !offer }, "Renewal notice sent");
      }
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { noticeSentFor: current.number } });
    }
    return sent;
  }

  // ---- Offers ----

  /** An active package's current version and its price for the period in the region; null when not offered. */
  async offer(packageId: string, period: BillingPeriod, region: PriceRegion): Promise<Offer | null> {
    const pkg = await this.prisma.package.findUnique({ where: { id: packageId }, select: { id: true, status: true, currentVersion: true } });
    if (!pkg || pkg.status !== "active") return null;
    const version = await this.prisma.packageVersion.findUnique({ where: { packageId_version: { packageId, version: pkg.currentVersion } } });
    const price = version && (await this.prisma.packagePrice.findUnique({ where: { versionId_region_period: { versionId: version.id, region, period } } }));
    if (!version || !price) return null;
    return { packageId, version, period, region, amount: price.amount, currency: REGION_CURRENCY[region] };
  }

  /**
   * What the next period is bought at: the scheduled change or the same package; an archived
   * package moves to its replacement, and with none (or one not sold in the region) it ends.
   */
  private async renewalOffer(sub: { packageId: string; period: BillingPeriod; scheduledPackageId: string | null; scheduledPeriod: BillingPeriod | null }, region: PriceRegion): Promise<Offer | null> {
    const packageId = sub.scheduledPackageId ?? sub.packageId;
    const period = sub.scheduledPeriod ?? sub.period;
    const pkg = await this.prisma.package.findUnique({ where: { id: packageId }, select: { status: true, replacementId: true } });
    if (!pkg) return null;
    if (pkg.status === "archived") return pkg.replacementId ? this.offer(pkg.replacementId, period, region) : null;
    return this.offer(packageId, period, region);
  }

  private async packageName(packageId: string): Promise<unknown> {
    const pkg = await this.prisma.package.findUnique({ where: { id: packageId }, select: { key: true, currentVersion: true, versions: { select: { version: true, name: true } } } });
    return pkg?.versions.find((v) => v.version === pkg.currentVersion)?.name ?? { en: pkg?.key ?? "", ar: pkg?.key ?? "" };
  }

  private description(offer: Offer): string {
    return `Orvistra: ${localized(offer.version.name, "en")}, ${offer.period.replace("month_", "")} month(s)`;
  }
}

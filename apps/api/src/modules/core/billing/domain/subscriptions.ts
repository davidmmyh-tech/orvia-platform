import { Injectable } from "@nestjs/common";
import { groupCreditBlocks } from "@orvistra/content";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { Payment, PackageVersion, Subscription } from "@/generated/prisma/client";
import type { BillingPeriod, Currency, LineFeature, SubscriptionEndReason, SubscriptionStatus } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { CHECKOUT_CANCELED, type PaymentOutcome } from "@/infra/providers/payments/payment-provider.port";
import { ProviderError } from "@/infra/providers/provider-error";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { BetterDeals } from "./better-deals";
import { BillingMail, localized } from "./billing-mail";
import { LinesEvent, SubscriptionsEvent } from "./billing.events";
import type { LocalizedTextDto, ScheduleChangeDto, StartSubscriptionDto, SubscriptionChoiceDto, SubscriptionDto, SubscriptionQuoteDto, SubscriptionStateDto } from "./billing.dto";
import { canMove, DAY_MS, LIVE_STATUSES, PENDING_LIMIT_MS, periodEnd, paidAheadDates, CURRENCY, endsSoon, GIVEN, REMINDER_DAYS, reminderDue, type Transition, TRANSITIONS } from "./billing-rules";
import { SUBSCRIPTION_VIEW, type SubscriptionRow, toSubscriptionDto } from "./billing-views";
import { addOnsClosed, sitesClosed, lineUnavailable, notFound, packageUnavailable, paymentFailed, paymentsUnavailable, subscriptionExists, subscriptionsClosed, subscriptionStateInvalid } from "./errors";
import { Credits } from "@/modules/core/entitlements/entitlements.module";
import { AddOnPurchases } from "./add-ons/add-on-purchases";
import { LinePurchases } from "./lines/line-purchases";
import { LineUses } from "./lines/line-uses";
import { creditRefusal } from "./lines/line-rules";
import { type FirstQuote, type RenewalQuote, RenewalQuotes, type RenewalTerms } from "./lines/renewal-quotes";
import { type ChargedLine, chargedLines, failureOf, type NewCharge, Payments } from "./payments/payments";
import { PaidPurposes } from "./payments/paid-purposes";

type Tx = Prisma.TransactionClient;

/** What a period would be bought at: the package's current version and its price. */
interface Offer {
  packageId: string;
  version: PackageVersion;
  period: BillingPeriod;
  amount: number;
  currency: Currency;
}

/** An offer as the renewal quote reads it. */
const termsOf = (offer: Offer): RenewalTerms => ({ limits: offer.version.limits, websitesCovered: offer.version.websitesCovered, period: offer.period, amount: offer.amount, currency: offer.currency });

/** A renewal's lines as its reminder lists them: each slot on its own, the credit blocks as one. */
const emailLines = (lines: RenewalQuote["lines"]) =>
  groupCreditBlocks(lines).map(({ feature, workspaceName, credits, amount }) => (feature === "aiCredits" ? { feature, credits: credits ?? 0, amount } : { feature, workspaceName, amount }));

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
    private readonly credits: Credits,
    private readonly addOns: AddOnPurchases,
    private readonly lines: LinePurchases,
    private readonly quotes: RenewalQuotes,
    private readonly uses: LineUses,
    private readonly deals: BetterDeals,
    private readonly purposes: PaidPurposes,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Subscriptions.name);
  }

  // ---- Reading ----

  /** The live subscription, else the last that ended. */
  async state(accountId: string): Promise<SubscriptionStateDto> {
    const [row, open] = await Promise.all([
      this.latest(accountId),
      this.flags.isEnabled("customer_subscriptions"),
    ]);
    const adapter = this.payments.active();
    const subscription = row ? toSubscriptionDto(row) : null;
    const ending = row?.status === "active" && row.periodEndsAt !== null && subscription?.nextPeriod !== "paid" && endsSoon(row.periodEndsAt, this.clock.now());
    return { subscription, subscriptionsOpen: open, paymentsOpen: adapter != null, simulated: adapter?.simulated ?? false, endsSoon: ending };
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
    const offer = await this.renewalOffer(sub);
    return offer ? { renewsAt: sub.periodEndsAt, quote: await this.quotes.quote(sub, termsOf(offer)) } : null;
  }

  /** What the next period of a live plan would be bought at: a package and period the owner is looking at, else what it renews into. Null: not offered. */
  async termsFor(sub: Pick<Subscription, "packageId" | "period" | "scheduledPackageId" | "scheduledPeriod">, choice: { packageId?: string; period?: BillingPeriod }): Promise<{ packageId: string; name: LocalizedTextDto; terms: RenewalTerms } | null> {
    const offer = choice.packageId && choice.period ? await this.offer(choice.packageId, choice.period) : await this.renewalOffer(sub);
    return offer && { packageId: offer.packageId, name: offer.version.name as unknown as LocalizedTextDto, terms: termsOf(offer) };
  }

  private async view(id: string, checkoutUrl: string | null = null): Promise<SubscriptionDto> {
    return toSubscriptionDto(await this.prisma.subscription.findUniqueOrThrow({ where: { id }, include: SUBSCRIPTION_VIEW }), checkoutUrl);
  }

  // ---- The owner's actions ----

  /**
   * Starts a subscription and pays its first period. With the simulator the payment is confirmed
   * in this request, so the answer is `active`; a real provider answers `pending_payment` with a
   * checkout URL. The price comes from the package, never the browser.
   */
  async start(accountId: string, body: StartSubscriptionDto): Promise<SubscriptionDto> {
    const repeat = await this.repeatedStart(accountId, body.startKey);
    if (repeat) return repeat;
    if (!(await this.flags.isEnabled("customer_subscriptions"))) throw subscriptionsClosed();
    if ((await this.prisma.subscription.count({ where: { accountId, status: { in: [...LIVE_STATUSES] } } })) > 0) throw subscriptionExists();

    const offer = await this.offer(body.packageId, body.period);
    if (!offer) throw packageUnavailable();
    // The plan and the slots bought with it, in one payment (renewing-lines.md).
    const quote = await this.firstQuote(accountId, offer, body);
    const adapter = this.payments.adapter();
    const created = await this.create(accountId, offer, body, { provider: adapter, amount: quote.total, lines: chargedLines(offer.amount, quote.lines) });
    if ("again" in created) return created.again;
    this.logger.info({ event: SubscriptionsEvent.started, accountId, subscriptionId: created.subscriptionId, paymentId: created.payment.id, provider: adapter.name, simulated: adapter.simulated }, "Subscription started");

    let outcome: PaymentOutcome;
    try {
      outcome = await this.payments.checkout(adapter, created.payment, this.description(offer));
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.settleAndApply(created.payment.id, outcome);
    if (settled.status === "failed") throw paymentFailed();
    return this.view(created.subscriptionId, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /**
   * Starts a plan staff give, free (given-plans.md): what an owner would buy, priced as they would,
   * with nothing charged and no provider asked. `record` writes who gave it, with it. The flag
   * `customer_subscriptions` is about owners buying, so it does not stop staff.
   */
  async startGiven(accountId: string, body: StartSubscriptionDto, by: { staffId: string; reason: string; message: string | null }, record: (tx: Tx, subscriptionId: string, worth: FirstQuote) => Promise<void>): Promise<SubscriptionDto> {
    const repeat = await this.repeatedStart(accountId, body.startKey);
    if (repeat) return repeat;
    if ((await this.prisma.subscription.count({ where: { accountId, status: { in: [...LIVE_STATUSES] } } })) > 0) throw subscriptionExists();
    const offer = await this.offer(body.packageId, body.period);
    if (!offer) throw packageUnavailable();
    const quote = await this.firstQuote(accountId, offer, body);
    // Its lines keep their monthly price, which later periods charge.
    const lines = chargedLines(0, quote.lines.map((line) => ({ ...line, amount: 0 })));
    const created = await this.create(accountId, offer, body, { provider: GIVEN, amount: 0, lines }, by, (tx, id) => record(tx, id, quote));
    if ("again" in created) return created.again;
    await this.settleAndApply(created.payment.id, { status: "succeeded", providerPaymentId: "" }, by.message);
    return this.view(created.subscriptionId);
  }

  /** The new subscription and its first charge, written together before any provider is called. `again`: the same key was sent twice at once. */
  private async create(
    accountId: string,
    offer: Offer,
    body: StartSubscriptionDto,
    charge: Pick<NewCharge, "provider" | "amount"> & { lines?: ChargedLine[] },
    given?: { staffId: string; reason: string },
    also?: (tx: Tx, subscriptionId: string) => Promise<void>,
  ): Promise<{ subscriptionId: string; payment: Payment } | { again: SubscriptionDto }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const now = this.clock.now();
        const sub = await tx.subscription.create({ data: { accountId, status: "pending_payment", packageId: offer.packageId, period: offer.period, startKey: body.startKey, createdAt: now, givenById: given?.staffId, givenReason: given?.reason } });
        const payment = await this.payments.createCharge(tx, { accountId, subscriptionId: sub.id, purpose: "subscription_start", ...charge, currency: offer.currency, packageVersionId: offer.version.id, billingPeriod: offer.period });
        // Who stays when there is not room for all: read when the payment is confirmed, whoever learns of it.
        const kept = body.keepWorkspaceIds;
        await tx.workspace.updateMany({ where: { accountId }, data: { keepAtRenewal: true } });
        if (kept) await tx.workspace.updateMany({ where: { accountId, id: { notIn: kept } }, data: { keepAtRenewal: false } });
        await also?.(tx, sub.id);
        return { subscriptionId: sub.id, payment };
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const again = await this.repeatedStart(accountId, body.startKey);
      if (again) return { again };
      throw subscriptionExists();
    }
  }

  /**
   * The answer a start key already had, so a repeat says the same as the first call: the
   * subscription (with its payment page while the first payment waits), or `payment_failed` when
   * that payment failed. Null for a new key.
   */
  private async repeatedStart(accountId: string, startKey: string): Promise<SubscriptionDto | null> {
    const sub = await this.prisma.subscription.findUnique({ where: { accountId_startKey: { accountId, startKey } }, select: { id: true, endReason: true } });
    if (!sub) return null;
    if (sub.endReason === "payment_failed") throw paymentFailed();
    return this.view(sub.id);
  }

  /** What a first purchase would charge and who would keep their place, before anything is paid. */
  async quote(accountId: string, body: SubscriptionChoiceDto): Promise<SubscriptionQuoteDto> {
    const offer = await this.offer(body.packageId, body.period);
    if (!offer) throw packageUnavailable();
    const [linesOpen, sitesOpen] = await Promise.all([this.flags.isEnabled("add_ons"), this.flags.isEnabled("sites")]);
    const quote = await this.firstQuote(accountId, offer, linesOpen ? body : { ...body, lines: undefined }, linesOpen);
    const count = (feature: LineFeature) => quote.lines.filter((line) => line.feature === feature);
    const betterDeal = await this.deals.find(accountId, {
      packageId: offer.packageId,
      period: offer.period,
      total: quote.total,
      extras: { workspaces: count("workspaces").length, websites: count("websites").length, credits: count("aiCredits").reduce((sum, line) => sum + (line.credits ?? 0), 0) },
    });
    // Websites are not sold while the flag `sites` is off.
    const offers = sitesOpen ? quote.offers : quote.offers.map((each) => (each.feature === "websites" ? { ...each, unavailable: each.unavailable ?? ("not_sold" as const) } : each));
    return { name: offer.version.name as unknown as LocalizedTextDto, period: quote.period, planAmount: quote.planAmount, currency: quote.currency, total: quote.total, lines: quote.lines, linesOpen, offers, betterDeal, covered: quote.covered, slotsToKeepAll: quote.slotsToKeepAll, workspaces: quote.workspaces };
  }

  /** A first purchase's quote, refused when it asks for what cannot be bought. */
  private async firstQuote(accountId: string, offer: Offer, body: SubscriptionChoiceDto, linesOpen?: boolean): Promise<FirstQuote> {
    const ask = { workspaces: body.lines?.workspaces ?? 0, websites: body.lines?.websites ?? 0, aiCredits: body.lines?.aiCredits ?? 0 };
    const asked = ask.workspaces + ask.websites + ask.aiCredits > 0;
    if (asked && !(linesOpen ?? (await this.flags.isEnabled("add_ons")))) throw addOnsClosed();
    if (ask.websites > 0 && !(await this.flags.isEnabled("sites"))) throw sitesClosed();
    const quote = await this.quotes.first(accountId, termsOf(offer), ask, body.keepWorkspaceIds);
    const refused = quote.offers.find((each) => each.unavailable && ask[each.feature] > 0);
    if (refused) throw lineUnavailable(refused.unavailable!);
    if (quote.unknownWorkspace) throw notFound("No such workspace in use");
    return quote;
  }

  /**
   * How many blocks of extra monthly credits the plan has from its next period (renewing-lines.md,
   * Extra credits). Nothing is charged or granted now: the renewal's payment charges that number and
   * the period it pays for grants it. Refused once that period is paid or being paid, whose terms are
   * fixed; choosing what the plan has now clears the choice.
   */
  async setNextCredits(accountId: string, actorId: string, blocks: number): Promise<void> {
    const linesOpen = await this.flags.isEnabled("add_ons");
    const live = await this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } } });
    // The free account, or a plan that ended: extra credits come with a paid plan only.
    if (!live) throw lineUnavailable("no_subscription");
    const terms = await this.renewalOffer(live);
    const sold = terms ? (await this.quotes.quote(live, termsOf(terms))).creditBlocks : null;
    await this.prisma.$transaction(async (tx) => {
      // The same lock as `payNext`: the number cannot change under a payment being opened.
      await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${live.id}::uuid FOR UPDATE`;
      const sub = await tx.subscription.findUniqueOrThrow({ where: { id: live.id } });
      const [paid, waiting, lines] = await Promise.all([
        this.payments.paidRenewal(sub.id, tx),
        tx.payment.count({ where: { subscriptionId: sub.id, kind: "charge", purpose: "renewal", status: "pending" } }),
        tx.subscriptionLine.findMany({ where: { subscriptionId: sub.id, feature: "aiCredits", endedAt: null }, orderBy: [{ startedAt: "asc" }, { id: "asc" }], select: { id: true } }),
      ]);
      const refused = creditRefusal({ status: sub.status, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, nextPeriodPaid: paid !== null }, sold?.offer?.monthlyPrice ?? null, { unlimited: sold?.unlimited ?? false, paymentWaiting: waiting > 0 });
      if (refused) throw lineUnavailable(refused);
      const chosen = sub.nextCreditBlocks ?? lines.length;
      // Closed (flag `add_ons`): fewer can still be chosen, more cannot.
      if (blocks > chosen && !linesOpen) throw addOnsClosed();
      await tx.subscription.update({ where: { id: sub.id }, data: { nextCreditBlocks: blocks === lines.length ? null : blocks } });
      // Each block reads as renewing or stopping, like any other line.
      const ids = lines.map((line) => line.id);
      await tx.subscriptionLine.updateMany({ where: { id: { in: ids.slice(0, blocks) } }, data: { renews: true } });
      await tx.subscriptionLine.updateMany({ where: { id: { in: ids.slice(blocks) } }, data: { renews: false } });
    });
    this.logger.info({ event: LinesEvent.creditsChosen, accountId, subscriptionId: live.id, actorId, blocks }, "Extra credits chosen for the next period");
  }

  /** The package and period to renew into, from the next renewal. Replaces any earlier change. */
  async scheduleChange(accountId: string, actorId: string, body: ScheduleChangeDto): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    if (!(await this.offer(body.packageId, body.period))) throw packageUnavailable();
    if (sub.cancelAtPeriodEnd) throw subscriptionStateInvalid("Resume the subscription before changing it");
    await this.refuseWhenPaidAhead(sub.id);
    const same = body.packageId === sub.packageId && body.period === sub.period;
    await this.prisma.$transaction((tx) => this.move(tx, sub, "scheduleChange", same ? { scheduledPackageId: null, scheduledPeriod: null } : { scheduledPackageId: body.packageId, scheduledPeriod: body.period }));
    this.logger.info({ event: SubscriptionsEvent.changeScheduled, accountId, subscriptionId: sub.id, actorId, packageId: body.packageId, period: body.period }, "Subscription change scheduled");
    return this.view(sub.id);
  }

  async clearScheduledChange(accountId: string, actorId: string): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    await this.refuseWhenPaidAhead(sub.id);
    await this.prisma.$transaction((tx) => this.move(tx, sub, "scheduleChange", { scheduledPackageId: null, scheduledPeriod: null }));
    this.logger.info({ event: SubscriptionsEvent.changeCleared, accountId, subscriptionId: sub.id, actorId }, "Scheduled change cleared");
    return this.view(sub.id);
  }

  /** Ends the subscription when its paid period ends. Clears any scheduled change. */
  async cancel(accountId: string, actorId: string): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    await this.refuseWhenPaidAhead(sub.id);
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

  /**
   * Pays the next period now (plan 13: the owner pays each period, at any time during the current
   * one). The amount is the renewal quote: the plan to renew into and every slot that renews. Paid,
   * it waits for the current period to end. With a payment already waiting for its provider, the
   * answer is that payment's checkout again, so nothing is paid twice.
   */
  async payNext(accountId: string, actorId: string): Promise<SubscriptionDto> {
    const sub = await this.live(accountId);
    if (sub.status !== "active" || !sub.periodEndsAt) throw subscriptionStateInvalid("No paid period to follow");
    if (sub.cancelAtPeriodEnd) throw subscriptionStateInvalid("Resume the subscription before paying for the next period");
    const offer = await this.renewalOffer(sub);
    if (!offer) throw packageUnavailable();
    const adapter = this.payments.adapter();
    const quote = await this.quotes.quote(sub, termsOf(offer));
    const lines = chargedLines(offer.amount, quote.lines);

    // One renewal payment at a time: the subscription's row is locked while it is decided.
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${sub.id}::uuid FOR UPDATE`;
      // The quote was worked out before the lock: a choice of credits saved in between is not what it charges.
      const { nextCreditBlocks } = await tx.subscription.findUniqueOrThrow({ where: { id: sub.id }, select: { nextCreditBlocks: true } });
      if (nextCreditBlocks !== sub.nextCreditBlocks) throw subscriptionStateInvalid("The next period's credits changed meanwhile");
      if (await this.payments.paidRenewal(sub.id, tx)) throw subscriptionStateInvalid("The next period is already paid");
      const waiting = await tx.payment.findFirst({ where: { subscriptionId: sub.id, kind: "charge", purpose: "renewal", status: "pending" } });
      if (waiting) return { payment: waiting, waiting: true };
      const payment = await this.payments.createCharge(tx, { accountId, subscriptionId: sub.id, purpose: "renewal", provider: adapter, amount: quote.total, currency: offer.currency, packageVersionId: offer.version.id, billingPeriod: offer.period, lines });
      return { payment, waiting: false };
    });
    if (created.waiting) return this.view(sub.id, created.payment.checkoutUrl);
    this.logger.info({ event: SubscriptionsEvent.payStarted, accountId, subscriptionId: sub.id, paymentId: created.payment.id, actorId, provider: adapter.name, simulated: adapter.simulated }, "Next period's payment started");

    let outcome: PaymentOutcome;
    try {
      outcome = await this.payments.checkout(adapter, created.payment, this.description(offer));
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.settleAndApply(created.payment.id, outcome);
    if (settled.status === "failed") throw paymentFailed();
    return this.view(sub.id, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /**
   * Gives up on a first payment still waiting (subscriptions-and-payments.md): its provider's page
   * is closed first, so nothing can be paid on it, then the subscription ends and the owner can
   * choose again. Paid just before, the payment is kept and the plan starts as it would have.
   */
  async cancelFirstPayment(accountId: string, actorId: string): Promise<SubscriptionDto> {
    // Not `live`: an owner whose plan already ended has nothing waiting either, and is told the same.
    const sub = await this.prisma.subscription.findFirst({ where: { accountId, status: "pending_payment" } });
    const payment = sub ? await this.prisma.payment.findFirst({ where: { subscriptionId: sub.id, kind: "charge", purpose: "subscription_start", status: "pending" } }) : null;
    if (!sub || !payment) throw subscriptionStateInvalid("No first payment is waiting");

    let outcome: PaymentOutcome;
    if (payment.providerPaymentId) {
      const adapter = this.payments.adapterOf(payment);
      if (!adapter) throw paymentsUnavailable();
      try {
        outcome = await adapter.closeCheckout(payment.providerPaymentId);
      } catch (error) {
        if (error instanceof ProviderError) throw paymentsUnavailable();
        throw error;
      }
      // Still being decided by the provider: nothing is given up on while money may move.
      if (outcome.status === "pending") throw subscriptionStateInvalid("The payment is still being completed");
    } else {
      // The provider never gave a page, so there is nothing to pay on.
      outcome = { status: "failed", providerPaymentId: "", failureCode: CHECKOUT_CANCELED };
    }
    const settled = await this.settleAndApply(payment.id, outcome);
    this.logger.info({ event: SubscriptionsEvent.firstPaymentCanceled, accountId, subscriptionId: sub.id, paymentId: payment.id, actorId, status: settled.status }, settled.status === "succeeded" ? "First payment was already paid" : "First payment canceled");
    return this.view(sub.id);
  }

  /** Once the next period is paid its terms are fixed: no change and no cancelling (a refund is asked instead). */
  private async refuseWhenPaidAhead(subscriptionId: string): Promise<void> {
    if (await this.payments.paidRenewal(subscriptionId)) throw subscriptionStateInvalid("The next period is already paid");
  }

  private async live(accountId: string) {
    const sub = await this.prisma.subscription.findFirst({ where: { accountId, status: { in: [...LIVE_STATUSES] } } });
    if (!sub) throw notFound("No live subscription");
    return sub;
  }

  // ---- Payments into subscriptions ----

  /**
   * Gives up on a payment pending past PENDING_LIMIT_MS. Its provider is asked first: one paid at the
   * last minute is kept, never failed with the money taken. A provider that cannot be asked leaves it
   * for the next run.
   */
  private async expire(payment: Payment): Promise<void> {
    const adapter = this.payments.adapterOf(payment);
    if (adapter && payment.providerPaymentId) {
      const outcome = await adapter.getPayment(payment.providerPaymentId);
      if (outcome.status === "succeeded") {
        await this.settleAndApply(payment.id, outcome);
        return;
      }
    }
    await this.settleAndApply(payment.id, { status: "failed", providerPaymentId: "", failureCode: "not_confirmed" });
  }

  /**
   * Records a payment's outcome and, if this call settled it, moves its subscription. Safe to call
   * from the request, an event and a job at once: the payment settles once. `note`: staff's words
   * for the email of a plan they gave.
   */
  async settleAndApply(paymentId: string, outcome: PaymentOutcome, note: string | null = null): Promise<Payment> {
    const { payment, changed } = await this.payments.settle(paymentId, outcome);
    if (changed) await this.afterPayment(payment, note);
    return payment;
  }

  private async afterPayment(payment: Payment, note: string | null): Promise<void> {
    if (payment.kind === "charge" && payment.purpose === "add_on") {
      await this.addOns.afterPayment(payment);
      return;
    }
    // A custom design is its request's to move (sites/custom-designs.md).
    if (payment.kind === "charge" && payment.purpose === "custom_design") {
      await this.purposes.afterPayment(payment);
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
    if (payment.purpose === "renewal") {
      if (payment.status === "succeeded") await this.renewalPaid(sub, payment);
      // A failed renewal payment changes nothing: the owner can pay again until the period ends.
      return;
    }
    if (payment.status === "succeeded") {
      await this.startPeriod(sub, payment, note);
      return;
    }
    if (payment.status === "failed") await this.end(sub, "firstPaymentFailed", "payment_failed");
  }

  /**
   * The next period is paid. It starts when the current one ends (the renewal job starts it), or at
   * once when that end has already passed (a payment confirmed late). The owner gets the receipt now.
   */
  private async renewalPaid(sub: Subscription, payment: Payment): Promise<void> {
    if (sub.status !== "active" || !sub.periodEndsAt) {
      // Paid for a subscription that ended meanwhile: staff refund it from the payment.
      this.logger.error({ event: SubscriptionsEvent.renewalPaid, accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, status: sub.status }, "Next period paid for a subscription that is no longer active");
      return;
    }
    const { startsAt, endsAt } = paidAheadDates(sub.periodEndsAt, payment.billingPeriod!)!;
    this.logger.info({ event: SubscriptionsEvent.renewalPaid, accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, simulated: payment.simulated }, "Next period paid");
    const version = await this.prisma.packageVersion.findUniqueOrThrow({ where: { id: payment.packageVersionId! }, select: { name: true } });
    await this.mail.toOwner(sub.accountId, `payment-received-${payment.id}`, (owner) => ({
      template: "payment_received",
      to: owner.email,
      locale: owner.locale,
      params: {
        name: owner.name,
        packageName: localized(version.name, owner.locale),
        period: payment.billingPeriod!,
        amount: payment.amount,
        currency: payment.currency,
        receiptNumber: payment.receiptNumber ?? "",
        startsOn: startsAt.toISOString(),
        endsOn: endsAt.toISOString(),
        test: payment.simulated,
        link: this.mail.links.receipt(sub.accountId, payment.id),
      },
    }));
    if (startsAt <= this.clock.now()) await this.startPeriod(sub, payment);
  }

  /** A paid charge starts its period, with the terms it was bought at copied onto it. */
  private async startPeriod(sub: { id: string; status: SubscriptionStatus; accountId: string; periodEndsAt: Date | null }, payment: Payment, note: string | null = null): Promise<void> {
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
          currency: payment.currency,
          amount: planLine?.amount ?? payment.amount,
          name: version.name as Prisma.InputJsonValue,
          limits: version.limits as Prisma.InputJsonValue,
          rolloverEnabled: version.rolloverEnabled,
          rolloverCap: version.rolloverCap,
          websitesCovered: version.websitesCovered,
          includesMarketing: version.includesMarketing,
          includesOwnDomain: version.includesOwnDomain,
          paymentId: payment.id,
        },
      });
      const common = { periodEndsAt: endsAt, packageId: version.packageId, period: payment.billingPeriod!, remindersSent: 0 };
      if (first) {
        await this.move(tx, sub, "activate", { ...common, activatedAt: this.clock.now() });
        // The plan it chose is paid: nothing is left to finish (customize-a-plan.md).
        await tx.chosenPlan.deleteMany({ where: { accountId: sub.accountId } });
        // Slots and credit blocks bought with the plan start with it, before its credits do: the
        // first month's allowance already has the blocks in it.
        slots.renewed = await this.lines.begin(tx, sub.id, payment, endsAt);
        // The plan's monthly credits start now, reset on this day of the month (add-ons-and-credits.md).
        await this.credits.startCycle(tx, sub.accountId, this.clock.now());
      } else {
        await this.move(tx, sub, "renew", { ...common, scheduledPackageId: null, scheduledPeriod: null, nextCreditBlocks: null });
        // The slots it charged for go on; the rest end with the period that just closed.
        slots = await this.lines.renew(tx, sub.id, payment, endsAt);
        // Its first month's credits, when they were already granted under the period before.
        await this.credits.renewCycle(tx, sub.accountId, startsAt);
      }
    });
    if (first && slots.renewed) this.logger.info({ event: LinesEvent.bought, accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, slots: slots.renewed }, "Slots bought with the plan");
    if (!first && (slots.renewed || slots.ended)) this.logger.info({ event: LinesEvent.renewed, accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, ...slots }, "Slots renewed with the plan");
    // Whatever the period does not make room for is locked or switched off; nothing is deleted. A
    // first purchase too: staff may have given more workspaces than the plan and its slots cover.
    // A plan that starts also brings back what was locked while there was none, up to its room.
    await this.uses.settle(sub.accountId, { newPeriod: true, restore: first });
    const fields = { accountId: sub.accountId, subscriptionId: sub.id, paymentId: payment.id, simulated: payment.simulated };
    if (!first) {
      // Its receipt went when it was paid (renewalPaid).
      this.logger.info({ event: SubscriptionsEvent.renewed, ...fields }, "Subscription renewed");
      return;
    }
    this.logger.info({ event: SubscriptionsEvent.activated, ...fields }, "Subscription active");
    if (payment.provider === GIVEN.name) {
      await this.mail.toOwner(sub.accountId, `plan-given-${payment.id}`, (owner) => ({
        template: "plan_given",
        to: owner.email,
        locale: owner.locale,
        params: { name: owner.name, packageName: localized(version.name, owner.locale), period: payment.billingPeriod!, endsOn: endsAt.toISOString(), message: note, link: this.mail.links.billing(sub.accountId) },
      }));
      return;
    }
    await this.mail.toOwner(sub.accountId, `subscription-started-${payment.id}`, (owner) => ({
      template: "subscription_started",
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

  /**
   * Cancels a live subscription at once: a refund, a lost chargeback, the account's deletion, or staff ending one they gave.
   * No refund of the unused part. Does nothing when nothing is live.
   */
  async cancelNow(subscriptionId: string, reason: Extract<SubscriptionEndReason, "refunded" | "chargeback" | "account_deleted" | "ended_by_staff">): Promise<boolean> {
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
    await this.prisma.$transaction((tx) => this.move(tx, sub, transition, { canceledAt: this.clock.now(), endReason: reason, cancelAtPeriodEnd: false, scheduledPackageId: null, scheduledPeriod: null }));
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
   * The renewal job (Renewals): fails payments not confirmed in 24 hours (a first one cancels its
   * subscription), then starts the paid next period of every period that ended, or ends the plan
   * when it was not paid (no grace, plan 13), and sends the reminders to pay. One subscription
   * failing never stops the others.
   */
  async runRenewals(): Promise<{ renewed: number; ended: number; waiting: number; errors: number }> {
    const now = this.clock.now();
    const summary = { renewed: 0, ended: 0, waiting: 0, errors: 0 };
    // First, so a renewal payment that never came is out of the way before its period is decided.
    const stale = await this.prisma.payment.findMany({ where: { status: "pending", purpose: { in: ["subscription_start", "renewal", "add_on", "line", "custom_design"] }, createdAt: { lte: new Date(now.getTime() - PENDING_LIMIT_MS) } } });
    for (const payment of stale) {
      await this.expire(payment).catch((err: unknown) => {
        summary.errors += 1;
        this.logger.error({ event: SubscriptionsEvent.renewalFailed, paymentId: payment.id, err }, "Expiring a pending payment failed");
      });
    }

    const due = await this.prisma.subscription.findMany({ where: { status: "active", periodEndsAt: { lte: now } }, orderBy: { periodEndsAt: "asc" } });
    for (const sub of due) {
      try {
        summary[await this.renewOne(sub)] += 1;
      } catch (err) {
        summary.errors += 1;
        this.logger.error({ event: SubscriptionsEvent.renewalFailed, subscriptionId: sub.id, err }, "Renewing a subscription failed");
      }
    }

    const reminders = await this.sendReminders(now);
    // Accounts left with no plan keep one workspace in use.
    const noPlan = await this.uses.settleWithoutPlan();
    summary.errors += noPlan.errors;
    this.logger.info({ event: SubscriptionsEvent.renewalsRan, due: due.length, ...summary, expired: stale.length, reminders, lockedWithoutPlan: noPlan.locked }, "Renewal job ran");
    await this.counters.markRun("renewals_ran");
    return summary;
  }

  /** A period that ended: its paid next period starts, or the plan ends. */
  private async renewOne(sub: Subscription): Promise<"renewed" | "ended" | "waiting"> {
    if (sub.cancelAtPeriodEnd) {
      await this.end(sub, "endAtPeriodEnd", "canceled_by_owner");
      return "ended";
    }
    const paid = await this.payments.paidRenewal(sub.id);
    if (paid) {
      await this.startPeriod(sub, paid);
      return "renewed";
    }
    // Paid but not yet confirmed (some ways are paid later): its event, reconciliation or its expiry decides.
    if (await this.payments.pendingRenewal(sub.id)) return "waiting";
    const offered = await this.renewalOffer(sub);
    await this.end(sub, offered ? "renewalUnpaid" : "endAtPeriodEnd", offered ? "renewal_unpaid" : "package_ended");
    return "ended";
  }

  /**
   * Reminds the owner to pay the next period, 7 days and 1 day before the current one ends, with
   * what it costs line by line (the plan, each slot with its workspace's name, the total). Not when
   * it is paid or set to end; when its package is no longer offered, says once that the plan ends.
   */
  private async sendReminders(now: Date): Promise<number> {
    const soon = await this.prisma.subscription.findMany({
      where: { status: "active", cancelAtPeriodEnd: false, periodEndsAt: { gt: now, lte: new Date(now.getTime() + REMINDER_DAYS[0] * DAY_MS) } },
      include: { periods: { orderBy: { number: "desc" }, take: 1 } },
    });
    let sent = 0;
    for (const sub of soon) {
      const current = sub.periods[0];
      const due = reminderDue(sub.periodEndsAt!, now, sub.remindersSent);
      if (!current || due === null || (await this.payments.paidRenewal(sub.id))) continue;
      const offer = await this.renewalOffer(sub);
      if (!offer) {
        await this.mail.toOwner(sub.accountId, `subscription-ending-${sub.id}-${current.number}`, (owner) => ({
          template: "subscription_ending",
          to: owner.email,
          locale: owner.locale,
          params: { name: owner.name, packageName: localized(current.name, owner.locale), endsOn: sub.periodEndsAt!.toISOString(), link: this.mail.links.billing(sub.accountId) },
        }));
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { remindersSent: REMINDER_DAYS.length } });
        sent += 1;
        this.logger.info({ event: SubscriptionsEvent.reminderSent, subscriptionId: sub.id, ending: true }, "Plan ending notice sent");
        continue;
      }
      const quote = await this.quotes.quote(sub, termsOf(offer));
      await this.mail.toOwner(sub.accountId, `renewal-due-${sub.id}-${current.number}-${due}`, (owner) => ({
        template: "renewal_due",
        to: owner.email,
        locale: owner.locale,
        params: {
          name: owner.name,
          packageName: localized(offer.version.name, owner.locale),
          period: offer.period,
          endsOn: sub.periodEndsAt!.toISOString(),
          last: due === REMINDER_DAYS.length - 1,
          planAmount: offer.amount,
          lines: emailLines(quote.lines),
          locking: quote.leave.length,
          total: quote.total,
          currency: offer.currency,
          link: this.mail.links.billing(sub.accountId),
        },
      }));
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { remindersSent: due + 1 } });
      sent += 1;
      this.logger.info({ event: SubscriptionsEvent.reminderSent, subscriptionId: sub.id, ending: false, reminder: due, lines: quote.lines.length }, "Reminder to pay sent");
    }
    return sent;
  }

  // ---- Offers ----

  /** An active package's current version and its price for the period; null when not offered. */
  async offer(packageId: string, period: BillingPeriod): Promise<Offer | null> {
    const pkg = await this.prisma.package.findUnique({ where: { id: packageId }, select: { id: true, status: true, currentVersion: true } });
    if (!pkg || pkg.status !== "active") return null;
    const version = await this.prisma.packageVersion.findUnique({ where: { packageId_version: { packageId, version: pkg.currentVersion } } });
    const price = version && (await this.prisma.packagePrice.findUnique({ where: { versionId_period: { versionId: version.id, period } } }));
    if (!version || !price) return null;
    return { packageId, version, period, amount: price.amount, currency: CURRENCY };
  }

  /**
   * What the next period is bought at: the scheduled change or the same package; an archived
   * package moves to its replacement, and with none (or one not sold for the period) it ends.
   */
  private async renewalOffer(sub: { packageId: string; period: BillingPeriod; scheduledPackageId: string | null; scheduledPeriod: BillingPeriod | null }): Promise<Offer | null> {
    const packageId = sub.scheduledPackageId ?? sub.packageId;
    const period = sub.scheduledPeriod ?? sub.period;
    const pkg = await this.prisma.package.findUnique({ where: { id: packageId }, select: { status: true, replacementId: true } });
    if (!pkg) return null;
    if (pkg.status === "archived") return pkg.replacementId ? this.offer(pkg.replacementId, period) : null;
    return this.offer(packageId, period);
  }

  private async packageName(packageId: string): Promise<unknown> {
    const pkg = await this.prisma.package.findUnique({ where: { id: packageId }, select: { key: true, currentVersion: true, versions: { select: { version: true, name: true } } } });
    return pkg?.versions.find((v) => v.version === pkg.currentVersion)?.name ?? { en: pkg?.key ?? "", ar: pkg?.key ?? "" };
  }

  private description(offer: Offer): string {
    return `Orvistra: ${localized(offer.version.name, "en")}, ${offer.period.replace("month_", "")} month(s)`;
  }
}

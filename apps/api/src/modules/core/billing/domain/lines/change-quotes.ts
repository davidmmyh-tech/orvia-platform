import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { BetterDeals } from "../better-deals";
import type { ChangeChoiceDto, ChangeQuoteDto } from "../billing.dto";
import { addOnsClosed, packageUnavailable, subscriptionStateInvalid } from "../errors";
import { Payments } from "../payments/payments";
import { Subscriptions } from "../subscriptions";
import { creditRefusal } from "./line-rules";
import { Lines, toRenewalDto } from "./lines";
import { RenewalQuotes } from "./renewal-quotes";

/**
 * What changes to a live plan come to, before anything is changed or paid (docs/features/billing/
 * customize-a-plan.md): the slots added are paid today for the days left; the package, the period
 * and the extra credits count from the next period; and the next payment is quoted with all of
 * them in it. The changes themselves go through the services that already make them
 * (`Subscriptions.scheduleChange`, `setNextCredits`, `LineUses.setRenewalList`, `Lines.buy`).
 */
@Injectable()
export class ChangeQuotes {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: Subscriptions,
    private readonly payments: Payments,
    private readonly lines: Lines,
    private readonly quotes: RenewalQuotes,
    private readonly deals: BetterDeals,
    private readonly flags: FeatureFlags,
  ) {}

  async quote(accountId: string, choice: ChangeChoiceDto): Promise<ChangeQuoteDto> {
    const sub = await this.prisma.subscription.findFirst({ where: { accountId, status: "active" } });
    if (!sub?.periodEndsAt) throw subscriptionStateInvalid("No paid period to change");
    if (sub.cancelAtPeriodEnd) throw subscriptionStateInvalid("Resume the subscription before changing it");
    const [paid, waiting] = await Promise.all([this.payments.paidRenewal(sub.id), this.payments.pendingRenewal(sub.id)]);
    // Its payment is opened: the next period's terms are fixed until it starts.
    if (paid ?? waiting) throw subscriptionStateInvalid("The next period is already paid, or its payment is waiting");

    const renewsInto = await this.subscriptions.termsFor(sub, choice);
    if (!renewsInto) throw packageUnavailable();
    const { packageId, name, terms } = renewsInto;
    const add = { workspaces: choice.workspaces ?? 0, websites: choice.websites ?? 0 };
    const [today, quote, workspaces, linesOpen] = await Promise.all([
      this.lines.quoteToday(accountId, add),
      this.quotes.quote({ ...sub, nextCreditBlocks: choice.aiCredits ?? sub.nextCreditBlocks }, terms, add),
      this.lines.workspacesOf(accountId),
      this.flags.isEnabled("add_ons"),
    ]);
    const { creditBlocks } = quote;
    if (!linesOpen && creditBlocks.renewing > (sub.nextCreditBlocks ?? creditBlocks.now)) throw addOnsClosed();
    const betterDeal = await this.deals.find(accountId, {
      packageId,
      period: quote.period,
      total: quote.total,
      extras: { workspaces: quote.slots.workspaces.renewing, websites: quote.slots.websites.renewing, credits: creditBlocks.renewing * (creditBlocks.offer?.credits ?? 0) },
    });
    return {
      packageId,
      name,
      currency: quote.currency,
      today: { total: today.total, days: today.days, lines: today.lines.map(({ feature, count, amount }) => ({ feature, count, amount })) },
      next: toRenewalDto(sub.periodEndsAt, quote, workspaces),
      covered: quote.covered,
      credits: {
        blocks: creditBlocks.renewing,
        offer: linesOpen && !creditBlocks.unlimited ? creditBlocks.offer : null,
        unavailable: creditRefusal({ status: sub.status, cancelAtPeriodEnd: false }, linesOpen ? (creditBlocks.offer?.monthlyPrice ?? null) : null, { unlimited: creditBlocks.unlimited, paymentWaiting: false }),
      },
      betterDeal,
    };
  }
}

import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import type { PriceRegion } from "@/generated/prisma/enums";
import type { Payment } from "@/generated/prisma/client";
import { PrismaService } from "@/infra/database/prisma.service";
import type { PaymentOutcome } from "@/infra/providers/payments/payment-provider.port";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { asBoughtAddOn, Entitlements, type Plan } from "@/modules/core/entitlements/entitlements.module";
import { ADD_ON_FEATURES, ADD_ON_SETTING_ID, type AddOnFeature, addOnTotal, type AddOnPrices, parseAddOnPrices } from "./add-on-rules";
import { AddOnsEvent } from "../billing.events";
import type { AddOnOfferDto, AddOnPurchaseDto, AddOnsDto, BuyAddOnDto } from "../billing.dto";
import { REGION_CURRENCY, regionOf } from "../billing-rules";
import { addOnsClosed, addOnUnavailable, cardRegionMismatch, paymentFailed } from "../errors";
import { failureOf, Payments } from "../payments/payments";
import { Subscriptions } from "../subscriptions";

const ADD_ON_VIEW = { id: true, feature: true, quantity: true, credits: true, paymentId: true, boughtAt: true, removedAt: true } as const;

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Add-ons (add-ons-and-credits.md): what an account can buy on top of its plan, and buying it.
 * Paid like a subscription's first period, in the account's region; applied once the payment is
 * confirmed (AddOnPurchases, through the subscription service's one settle path).
 */
@Injectable()
export class AddOns {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: Payments,
    private readonly subscriptions: Subscriptions,
    private readonly entitlements: Entitlements,
    private readonly flags: FeatureFlags,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AddOns.name);
  }

  async list(accountId: string): Promise<AddOnsDto> {
    const [account, setting, plan, open, bought] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } }),
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID } }),
      this.entitlements.plan(accountId),
      this.flags.isEnabled("add_ons"),
      this.prisma.accountAddOn.findMany({ where: { accountId }, orderBy: { boughtAt: "desc" }, select: ADD_ON_VIEW }),
    ]);
    const region = regionOf(account.billingCountry);
    const slot = this.payments.slotAdapter(region);
    const prices = parseAddOnPrices(setting?.prices);
    const packSize = setting?.creditPackSize ?? null;
    return {
      region,
      open,
      paymentsOpen: slot != null,
      simulated: slot?.simulated ?? false,
      offers: ADD_ON_FEATURES.map((feature) => this.offer(feature, prices, packSize, plan, region)),
      bought: bought.map(asBoughtAddOn),
    };
  }

  /**
   * Buys `quantity` of an add-on at the region's price now. With the simulator the payment is
   * confirmed in this request, so the add-on counts at once; a real provider answers `pending`
   * with a checkout URL. The same `purchaseKey` again answers the same purchase.
   */
  async buy(accountId: string, body: BuyAddOnDto): Promise<AddOnPurchaseDto> {
    const repeat = await this.prisma.payment.findUnique({ where: { accountId_purchaseKey: { accountId, purchaseKey: body.purchaseKey } } });
    if (repeat) return this.view(repeat);
    if (!(await this.flags.isEnabled("add_ons"))) throw addOnsClosed();

    const [account, setting, plan] = await Promise.all([
      this.prisma.account.findUniqueOrThrow({ where: { id: accountId }, select: { billingCountry: true } }),
      this.prisma.addOnSetting.findUnique({ where: { id: ADD_ON_SETTING_ID } }),
      this.entitlements.plan(accountId),
    ]);
    const region = regionOf(account.billingCountry);
    const offer = this.offer(body.feature, parseAddOnPrices(setting?.prices), setting?.creditPackSize ?? null, plan, region);
    if (offer.unavailable || offer.unitPrice === null) throw addOnUnavailable(offer.unavailable ?? "not_sold");
    const adapter = this.payments.adapter(region);
    const amount = addOnTotal(offer.unitPrice, body.quantity);
    const credits = body.feature === "aiCredits" ? body.quantity * offer.packSize! : null;

    let payment: Payment;
    try {
      payment = await this.prisma.$transaction((tx) =>
        this.payments.createCharge(tx, {
          accountId,
          purpose: "add_on",
          slot: region,
          provider: adapter,
          amount,
          currency: offer.currency,
          addOn: { feature: body.feature, quantity: body.quantity, credits },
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
    this.logger.info({ event: AddOnsEvent.started, accountId, paymentId: payment.id, feature: body.feature, quantity: body.quantity, amount, currency: offer.currency, slot: region, provider: adapter.name, simulated: adapter.simulated }, "Add-on purchase started");

    let outcome: PaymentOutcome;
    try {
      outcome = await adapter.createCheckout({ paymentId: payment.id, amount, currency: offer.currency as "EGP" | "USD", description: `Orvia add-on: ${body.quantity} × ${body.feature}`, saveCard: false });
    } catch (error) {
      outcome = failureOf(error);
    }
    const settled = await this.subscriptions.settleAndApply(payment.id, outcome);
    if (settled.status === "failed") throw settled.failureCode === "card_region_mismatch" ? cardRegionMismatch() : paymentFailed();
    return this.view(settled, outcome.status === "pending" ? (outcome.checkoutUrl ?? null) : null);
  }

  /**
   * Whether the account can buy one add-on now. Only while it has a plan, only for a limited
   * feature, and only with a price in its region (and, for credits, a pack size).
   */
  private offer(feature: AddOnFeature, prices: AddOnPrices, packSize: number | null, plan: Plan, region: PriceRegion): AddOnOfferDto {
    const unitPrice = prices[feature][region];
    const base = { feature, unitPrice, currency: REGION_CURRENCY[region], packSize: feature === "aiCredits" ? packSize : null };
    const limit = plan.limits?.[feature];
    const unavailable = !limit || plan.source === "none" ? ("no_plan" as const) : limit.unlimited ? ("unlimited" as const) : unitPrice === null || (feature === "aiCredits" && !packSize) ? ("not_sold" as const) : null;
    return { ...base, unavailable };
  }

  private async view(payment: Payment, checkoutUrl: string | null = null): Promise<AddOnPurchaseDto> {
    const addOn = await this.prisma.accountAddOn.findUnique({ where: { paymentId: payment.id }, select: ADD_ON_VIEW });
    return { status: payment.status, paymentId: payment.id, addOn: addOn && asBoughtAddOn(addOn), checkoutUrl };
  }
}

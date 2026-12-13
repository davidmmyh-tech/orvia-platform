import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Payment } from "../../../../generated/prisma/client";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { Credits } from "../../entitlements/entitlements.module";
import { BillingMail } from "./billing-mail";
import { AddOnsEvent } from "./billing.events";

/**
 * Applies add-on payments (add-ons-and-credits.md): a confirmed one adds the add-on for good, a
 * refund removes it. Called by the subscription service when an add-on payment settles, whoever
 * learned of it first, and by refunds; never buys anything itself.
 */
@Injectable()
export class AddOnPurchases {
  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: Credits,
    private readonly mail: BillingMail,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AddOnPurchases.name);
  }

  /** A settled add-on charge: confirmed adds it (once, keyed by the payment); failed adds nothing. */
  async afterPayment(payment: Payment): Promise<void> {
    const fields = { accountId: payment.accountId, paymentId: payment.id, feature: payment.addOnFeature, quantity: payment.addOnQuantity, slot: payment.slot, simulated: payment.simulated };
    if (payment.status === "failed") {
      this.logger.info({ event: AddOnsEvent.failed, ...fields, failureCode: payment.failureCode }, "Add-on payment failed; nothing added");
      return;
    }
    if (payment.status !== "succeeded" || !payment.accountId || !payment.addOnFeature || !payment.addOnQuantity) return;
    const accountId = payment.accountId;
    const feature = payment.addOnFeature;
    const quantity = payment.addOnQuantity;

    const added = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.accountAddOn.createMany({
        data: [{ accountId, feature, quantity, credits: payment.addOnCredits, paymentId: payment.id, boughtAt: this.clock.now() }],
        skipDuplicates: true,
      });
      if (count === 0) return false;
      if (feature === "aiCredits" && payment.addOnCredits) await this.credits.addPack(tx, accountId, payment.addOnCredits, payment.id);
      return true;
    });
    if (!added) return;
    this.logger.info({ event: AddOnsEvent.bought, ...fields, credits: payment.addOnCredits }, "Add-on bought");
    await this.mail.toOwner(accountId, `add-on-bought-${payment.id}`, (owner) => ({
      template: "add_on_bought",
      to: owner.email,
      locale: owner.locale,
      params: {
        name: owner.name,
        feature,
        quantity,
        credits: payment.addOnCredits,
        amount: payment.amount,
        currency: payment.currency,
        receiptNumber: payment.receiptNumber ?? "",
        test: payment.simulated,
        link: this.mail.links.receipt(accountId, payment.id),
      },
    }));
  }

  /**
   * A refund of an add-on's payment removes the add-on. People and workspaces stop counting at once
   * (nothing is deleted: the account cannot add more until it is under its limit); a credit pack
   * takes back what is left of it.
   */
  async remove(paymentId: string): Promise<void> {
    const removed = await this.prisma.$transaction(async (tx) => {
      const addOn = await tx.accountAddOn.findUnique({ where: { paymentId } });
      if (!addOn || addOn.removedAt) return null;
      const { count } = await tx.accountAddOn.updateMany({ where: { id: addOn.id, removedAt: null }, data: { removedAt: this.clock.now() } });
      if (count === 0) return null;
      if (addOn.feature === "aiCredits" && addOn.credits) await this.credits.removePack(tx, addOn.accountId, addOn.credits, paymentId);
      return addOn;
    });
    if (removed) this.logger.info({ event: AddOnsEvent.removed, accountId: removed.accountId, paymentId, feature: removed.feature, quantity: removed.quantity }, "Add-on removed by a refund");
  }
}

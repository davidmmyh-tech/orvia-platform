import { Injectable } from "@nestjs/common";
import type { Payment } from "@/generated/prisma/client";

/** Whoever sells one thing bought once, outside billing: what happens once its payment settles, and when it is refunded. */
export interface PaidPurpose {
  /** The payment settled (succeeded or failed). Called once per payment, by billing's one settle path. */
  afterPayment(payment: Payment): Promise<void>;
  /** A staff refund of its payment went through. */
  afterRefund(payment: Payment): Promise<void>;
}

/**
 * The purchases billing takes payment for on another module's behalf: a custom design
 * (docs/features/sites/custom-designs.md). That module adds itself at start: it builds on billing,
 * so billing cannot ask it by name.
 */
@Injectable()
export class PaidPurposes {
  private customDesign: PaidPurpose | null = null;

  useForCustomDesigns(handler: PaidPurpose): void {
    this.customDesign = handler;
  }

  afterPayment(payment: Payment): Promise<void> {
    return this.known().afterPayment(payment);
  }

  afterRefund(payment: Payment): Promise<void> {
    return this.known().afterRefund(payment);
  }

  /** None is a module left out at start, never a state to work around. */
  private known(): PaidPurpose {
    if (!this.customDesign) throw new Error("No handler for custom design payments: DesignsModule is not loaded");
    return this.customDesign;
  }
}

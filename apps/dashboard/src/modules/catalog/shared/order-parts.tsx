import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { OrderStatus, PaymentStatus } from "./orders.service";

/** What needs the merchant (warn), what is moving (info), what went through (ok), what did not (bad). */
const STATUS_TONE = {
  awaiting_payment: "off",
  received: "warn",
  approved: "info",
  shipped: "info",
  delivered: "ok",
  cancelled: "off",
  declined: "off",
  refused_at_delivery: "bad",
  returned: "bad",
} as const satisfies Record<OrderStatus, string>;
const PAYMENT_TONE = { unpaid: "off", paid: "ok", refunded: "bad" } as const satisfies Record<PaymentStatus, string>;

/** An order's status as a badge. UI only. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useT();
  return <Badge variant={STATUS_TONE[status]}>{t(`orders.status.${status}`)}</Badge>;
}

/** Whether it is paid, as a badge. UI only. */
export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const { t } = useT();
  return <Badge variant={PAYMENT_TONE[status]}>{t(`orders.payment.${status}`)}</Badge>;
}

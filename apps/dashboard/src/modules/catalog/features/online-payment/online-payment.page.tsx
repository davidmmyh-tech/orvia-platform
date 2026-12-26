import { CircleCheck, CreditCard, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { ComingPage } from "@/lib/coming-page";
import { useT } from "@/lib/i18n";

const POINTS = [
  { title: "catalog.onlinePayment.checkout.title", body: "catalog.onlinePayment.checkout.body", icon: CreditCard },
  { title: "catalog.onlinePayment.yours.title", body: "catalog.onlinePayment.yours.body", icon: Wallet },
  { title: "catalog.onlinePayment.paid.title", body: "catalog.onlinePayment.paid.body", icon: CircleCheck },
] as const;

/**
 * Paying online on the store (the owner's decision, 2026-12-26), while staff have not opened it
 * (`store_payments`): what is coming, and that shoppers pay in cash today. Once it is open the
 * settings page takes its place (commerce/online-payment.md).
 */
export function OnlinePaymentPage({ ordersLink }: { ordersLink: (label: string) => ReactNode }) {
  const { t } = useT();
  return <ComingPage title="catalog.onlinePayment.title" intro="catalog.onlinePayment.intro" points={POINTS} now="catalog.onlinePayment.now" link={ordersLink(t("catalog.onlinePayment.orders"))} />;
}

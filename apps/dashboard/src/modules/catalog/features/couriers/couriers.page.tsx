import { MapPin, PackageCheck, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { ComingPage } from "../../shared/coming-page";

const POINTS = [
  { title: "catalog.couriers.book.title", body: "catalog.couriers.book.body", icon: Truck },
  { title: "catalog.couriers.label.title", body: "catalog.couriers.label.body", icon: PackageCheck },
  { title: "catalog.couriers.track.title", body: "catalog.couriers.track.body", icon: MapPin },
] as const;

/**
 * Handing a store's orders to a courier from the dashboard (the owner's decision, 2026-12-24): not
 * built yet, and no courier is chosen. The page says what is coming and that today a store ships
 * by its own shipping ways (commerce/checkout.md).
 */
export function CouriersPage({ shippingLink }: { shippingLink: (label: string) => ReactNode }) {
  const { t } = useT();
  return <ComingPage title="catalog.couriers.title" intro="catalog.couriers.intro" points={POINTS} now="catalog.couriers.now" link={shippingLink(t("catalog.couriers.shipping"))} />;
}

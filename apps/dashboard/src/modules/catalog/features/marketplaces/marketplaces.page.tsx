import { Badge } from "@orvistra/ui/ui/badge";
import { Layers, RefreshCw, Store } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { ComingPage } from "../../shared/coming-page";
import amazonLogo from "./logos/amazon.svg";
import jumiaLogo from "./logos/jumia.png";
import noonLogo from "./logos/noon.svg";

/**
 * The marketplaces named as examples (the owner's choice, 2026-12-24), by their own names, which are
 * not translated, each with its own logo as its owner draws it (`logos/SOURCES.md`).
 */
export const MARKETPLACES: ReadonlyArray<{ id: string; name: string; logo: string }> = [
  { id: "amazon", name: "Amazon", logo: amazonLogo },
  { id: "noon", name: "noon", logo: noonLogo },
  { id: "jumia", name: "Jumia", logo: jumiaLogo },
];

const POINTS = [
  { title: "catalog.marketplaces.one.title", body: "catalog.marketplaces.one.body", icon: Layers },
  { title: "catalog.marketplaces.list.title", body: "catalog.marketplaces.list.body", icon: Store },
  { title: "catalog.marketplaces.follow.title", body: "catalog.marketplaces.follow.body", icon: RefreshCw },
] as const;

/**
 * Selling the store's products on marketplaces too (plans/16-marketplaces.md): not built yet. The
 * page says what is coming and that nothing can be connected today.
 */
export function MarketplacesPage({ productsLink }: { productsLink: (label: string) => ReactNode }) {
  const { t } = useT();
  return (
    <ComingPage title="catalog.marketplaces.title" intro="catalog.marketplaces.intro" points={POINTS} now="catalog.marketplaces.now" link={productsLink(t("catalog.marketplaces.products"))}>
      <ul aria-label={t("catalog.marketplaces.list")} className="grid gap-3 sm:grid-cols-3">
        {MARKETPLACES.map((marketplace) => (
          <li key={marketplace.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-4">
            {/* A logo is drawn for a white ground: it keeps one in both themes. */}
            <span className="flex h-11 items-center rounded-lg bg-white px-3">
              <img src={marketplace.logo} alt={marketplace.name} className="h-6 w-auto max-w-28 object-contain" />
            </span>
            <Badge variant="off">{t("nav.soon")}</Badge>
          </li>
        ))}
      </ul>
    </ComingPage>
  );
}

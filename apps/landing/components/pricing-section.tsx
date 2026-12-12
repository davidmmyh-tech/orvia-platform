import { headers } from "next/headers";
import { localizeHref, regionForCountry, t, type Locale } from "@orvia/content";
import { getPackages } from "@/lib/content";
import { PricingCards, type PricingCard } from "./pricing-cards";

/**
 * Async server component: reads the section's text and the active packages, in order, with their
 * cards and prices (billing/packages-and-prices.md), and renders both regions' prices into the HTML.
 * The first region shown comes from Cloudflare's CF-IPCountry header: display only, never what
 * anyone pays, never stored or logged. The switches run in the browser (PricingCards).
 */
export async function PricingSection({ locale }: { locale: Locale }) {
  const [{ text: pricing, packages, vatNotes }, requestHeaders] = await Promise.all([getPackages(), headers()]);
  // Not set up yet in the admin: no section, rather than one without its words.
  if (!pricing) return null;
  const region = regionForCountry(requestHeaders.get("cf-ipcountry"));

  const cards: PricingCard[] = packages.map((pkg) => ({
    key: pkg.key,
    name: t(pkg.name, locale),
    description: t(pkg.description, locale),
    features: pkg.card.features.map((feature) => t(feature, locale)),
    cta: t(pkg.card.cta, locale),
    href: localizeHref("#start", locale),
    highlighted: pkg.card.highlighted,
    prices: pkg.prices,
  }));

  return (
    <section id="pricing" className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">
        <div className="flex max-w-[640px] flex-col gap-3.5">
          <h2 className="font-display text-4xl font-bold leading-[1.15] tracking-[-0.03em] md:text-[44px]">
            {t(pricing.title, locale)}
          </h2>
          <p className="text-lg leading-relaxed text-muted-foreground">{t(pricing.subtitle, locale)}</p>
        </div>

        {cards.length > 0 && (
          <PricingCards
            locale={locale}
            initialRegion={region}
            cards={cards}
            labels={{
              badge: t(pricing.badge, locale),
              regionSwitch: t(pricing.switchLabels.region, locale),
              periodSwitch: t(pricing.switchLabels.period, locale),
              regions: { egypt: t(pricing.regions.egypt, locale), global: t(pricing.regions.global, locale) },
              periods: {
                month_1: { label: t(pricing.periods.month_1.label, locale), suffix: t(pricing.periods.month_1.suffix, locale) },
                month_3: { label: t(pricing.periods.month_3.label, locale), suffix: t(pricing.periods.month_3.suffix, locale) },
                month_6: { label: t(pricing.periods.month_6.label, locale), suffix: t(pricing.periods.month_6.suffix, locale) },
                month_12: { label: t(pricing.periods.month_12.label, locale), suffix: t(pricing.periods.month_12.suffix, locale) },
              },
              saving: t(pricing.saving, locale),
              vatNotes: { egypt: vatNotes.egypt ? t(vatNotes.egypt, locale) : null, global: vatNotes.global ? t(vatNotes.global, locale) : null },
            }}
          />
        )}
      </div>
    </section>
  );
}

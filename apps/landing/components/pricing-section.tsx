import { formatNumber, localizeHref, t, type Locale } from "@orvistra/content";
import { getPackages } from "@/lib/content";
import { dashboardLinks } from "@/lib/dashboard";
import { PricingCards, type PricingCard, type TrialCard } from "./pricing-cards";

/**
 * Async server component: reads the section's text and the active packages, in order, with their
 * cards and prices (billing/packages-and-prices.md). One currency, EGP, for every visitor (plan 14).
 * The period switch runs in the browser (PricingCards).
 */
export async function PricingSection({ locale }: { locale: Locale }) {
  const { text: pricing, packages, trial, vatNote } = await getPackages();
  // Not set up yet in the admin: no section, rather than one without its words.
  if (!pricing) return null;
  // Sign-up in the dashboard: a package's button adds its choice there (PricingCards); without an address, the page's #start.
  const start = dashboardLinks(locale)?.signUp ?? localizeHref("#start", locale);

  const cards: PricingCard[] = packages.map((pkg) => ({
    key: pkg.key,
    name: t(pkg.name, locale),
    description: t(pkg.description, locale),
    // The storage line is written from the package's own limit, never typed into the card.
    features: [
      // What the package includes, from its own facts: never typed into the card.
      ...(pkg.includesMarketing ? [t(pricing.includes.marketing, locale)] : []),
      ...(pkg.websitesCovered > 0 ? [t(pricing.includes.website, locale).replace("{count}", formatNumber(pkg.websitesCovered, locale))] : []),
      ...(pkg.includesOwnDomain ? [t(pricing.includes.ownDomain, locale)] : []),
      pkg.limits.storageMb.unlimited
        ? t(pricing.storage.unlimited, locale)
        : t(pricing.storage.limited, locale).replace("{mb}", formatNumber(pkg.limits.storageMb.max, locale)),
      ...pkg.card.features.map((feature) => t(feature, locale)),
    ],
    cta: t(pkg.card.cta, locale),
    href: start,
    highlighted: pkg.card.highlighted,
    prices: pkg.prices,
  }));

  // The free trial's card, first, while staff show it (billing/trial-and-limits.md). Its length comes from the setting.
  const trialCard: TrialCard | null = trial
    ? {
        name: t(trial.card.name, locale),
        description: t(trial.card.description, locale),
        headline: t(trial.card.headline, locale).replace("{days}", formatNumber(trial.days, locale)),
        features: trial.card.features.map((feature) => t(feature, locale)),
        cta: t(trial.card.cta, locale),
        href: start,
      }
    : null;

  return (
    <section id="pricing" className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">
        <div className="flex max-w-[640px] flex-col gap-3.5">
          <h2 className="font-display text-4xl font-bold leading-[1.15] tracking-[-0.03em] md:text-[44px]">
            {t(pricing.title, locale)}
          </h2>
          <p className="text-lg leading-relaxed text-muted-foreground">{t(pricing.subtitle, locale)}</p>
        </div>

        {(cards.length > 0 || trialCard) && (
          <PricingCards
            locale={locale}
            trial={trialCard}
            cards={cards}
            labels={{
              badge: t(pricing.badge, locale),
              periodSwitch: t(pricing.switchLabels.period, locale),
              periods: {
                month_1: { label: t(pricing.periods.month_1.label, locale), suffix: t(pricing.periods.month_1.suffix, locale) },
                month_3: { label: t(pricing.periods.month_3.label, locale), suffix: t(pricing.periods.month_3.suffix, locale) },
                month_6: { label: t(pricing.periods.month_6.label, locale), suffix: t(pricing.periods.month_6.suffix, locale) },
                month_12: { label: t(pricing.periods.month_12.label, locale), suffix: t(pricing.periods.month_12.suffix, locale) },
              },
              saving: t(pricing.saving, locale),
              vatNote: vatNote ? t(vatNote, locale) : null,
            }}
          />
        )}
      </div>
    </section>
  );
}

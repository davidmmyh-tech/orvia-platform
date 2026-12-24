import { formatNumber, localizeHref, t, type Locale, type PricingText } from "@orvistra/content";
import { type PackageFact, packageFacts } from "@orvistra/content/billing";
import { getPackages } from "@/lib/content";
import { CONTACT } from "@/lib/contact";
import { dashboardLinks } from "@/lib/dashboard";
import { copyFor } from "@/copy";
import { PricingCards, type FreeCard, type PricingCard } from "./pricing-cards";

/** One thing a package includes, in the section's words (edited under Packages, Landing text). */
function factLine(fact: PackageFact, pricing: PricingText, locale: Locale): string {
  const counted = (words: PricingText["title"], count: number, slot = "{count}") => t(words, locale).replace(slot, formatNumber(count, locale));
  const limited = (words: PricingText["storage"], max: number | null, slot?: string) => (max === null ? t(words.unlimited, locale) : counted(words.limited, max, slot));
  switch (fact.kind) {
    case "marketing":
      return t(pricing.includes.marketing, locale);
    case "websites":
      return counted(pricing.includes.website, fact.count);
    case "ownDomain":
      return t(pricing.includes.ownDomain, locale);
    case "customDesigns":
      return counted(pricing.includes.customDesigns, fact.count);
    case "users":
      return limited(pricing.limits.users, fact.max);
    case "workspaces":
      return limited(pricing.limits.workspaces, fact.max);
    case "aiCredits":
      return limited(pricing.limits.credits, fact.max);
    case "rollover":
      return counted(pricing.limits.rollover, fact.cap);
    case "storageMb":
      return limited(pricing.storage, fact.max, "{mb}");
  }
}

/**
 * Async server component: reads the section's text and the active packages, in order, with their
 * cards and prices (billing/packages-and-prices.md). One currency, EGP, for every visitor (plan 14).
 * The period switch runs in the browser (PricingCards).
 */
export async function PricingSection({ locale }: { locale: Locale }) {
  const { text: pricing, packages, free, vatNote, subscriptionsOpen } = await getPackages();
  // Not set up yet in the admin: no section, rather than one without its words.
  if (!pricing) return null;
  // Sign-up in the dashboard: a package's button adds its choice there (PricingCards); without an address, the page's #start.
  const start = dashboardLinks(locale)?.signUp ?? localizeHref("#start", locale);

  const cards: PricingCard[] = packages.map((pkg) => ({
    key: pkg.key,
    kind: pkg.kind,
    name: t(pkg.name, locale),
    description: t(pkg.description, locale),
    // Every option the package has, from its own facts (never typed into the card), then the lines staff wrote.
    features: [...packageFacts(pkg).map((fact) => factLine(fact, pricing, locale)), ...pkg.card.features.map((feature) => t(feature, locale))],
    cta: t(pkg.card.cta, locale),
    href: start,
    highlighted: pkg.card.highlighted,
    prices: pkg.prices,
  }));

  // The free account's card, first (billing/free-account.md): the words are the landing's, the numbers the API's.
  const copy = copyFor(locale);
  const words = copy.freeCard;
  const n = (value: number) => formatNumber(value, locale);
  const freeCard: FreeCard = {
    name: words.name,
    description: words.description,
    priceSuffix: words.priceSuffix,
    features: [
      words.features.team,
      ...(free.aiCredits > 0 ? [words.features.credits.replace("{count}", n(free.aiCredits))] : []),
      words.features.storage.replace("{mb}", n(free.storageMb)),
      free.users === 1 && free.workspaces === 1
        ? words.features.solo
        : words.features.people.replace("{users}", n(free.users)).replace("{workspaces}", n(free.workspaces)),
      words.features.store,
    ],
    goLive: words.goLive,
    cta: words.cta,
    href: start,
  };

  return (
    <section id="pricing" className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">
        <div className="flex max-w-[640px] flex-col gap-3.5">
          <h2 className="font-display text-4xl font-bold leading-[1.15] tracking-[-0.03em] md:text-[44px]">
            {t(pricing.title, locale)}
          </h2>
          <p className="text-lg leading-relaxed text-muted-foreground">{t(pricing.subtitle, locale)}</p>
        </div>

        <PricingCards
          locale={locale}
          free={freeCard}
          cards={cards}
          closed={subscriptionsOpen ? null : { ...copy.plansClosed, contactHref: localizeHref("/contact", locale), phone: CONTACT.phone }}
          labels={{
            badge: t(pricing.badge, locale),
            view: copy.pricingView,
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
      </div>
    </section>
  );
}

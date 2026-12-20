import type { Locale } from "@orvistra/content";
import { copyFor } from "@/copy";
import { PricingSection } from "@/components/pricing-section";
import { Closing } from "./closing";
import { Faq } from "./faq";
import { Flow } from "./flow";
import { Hero } from "./hero";
import { Sell } from "./sell";
import { Setup } from "./setup";
import { Store } from "./store";
import { Team } from "./team";

/**
 * The home page, in the order of the flow: what Orvistra is, how it works from the brief to the
 * order, the team, the one-click setups, the store's templates, selling, then pricing (edited
 * under Packages in the admin), questions and the way in.
 */
export function HomePage({ locale }: { locale: Locale }) {
  const copy = copyFor(locale);
  const props = { copy, locale };
  return (
    <>
      <Hero {...props} />
      <Flow {...props} />
      <Team {...props} />
      <Setup {...props} />
      <Store {...props} />
      <Sell {...props} />
      <PricingSection locale={locale} />
      <Faq {...props} />
      <Closing {...props} />
    </>
  );
}

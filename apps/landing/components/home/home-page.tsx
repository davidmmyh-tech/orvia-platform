import type { Locale } from "@orvistra/content";
import { copyFor } from "@/copy";
import { PricingSection } from "@/components/pricing-section";
import { Closing } from "./closing";
import { Coming } from "./coming";
import { Easier } from "./easier";
import { Faq } from "./faq";
import { Flow } from "./flow";
import { Gather } from "./gather";
import { Hero } from "./hero";
import { Sell } from "./sell";
import { Store } from "./store";
import { Team } from "./team";

/**
 * The home page tells one idea, one chat that conducts a team: the chat at work, scattered work
 * gathering into the mark, the same job with AI tools and here, what the person does, the team as a band to play, then what it leads
 * to (the store's templates, selling), what is coming, pricing (edited under Packages in the admin), questions
 * and an empty message to start from.
 */
export function HomePage({ locale }: { locale: Locale }) {
  const copy = copyFor(locale);
  const props = { copy, locale };
  return (
    <>
      <Hero {...props} />
      <Gather copy={copy} />
      <Easier copy={copy} />
      <Flow {...props} />
      <Team {...props} />
      <Store {...props} />
      <Sell {...props} />
      <Coming {...props} />
      <PricingSection locale={locale} />
      <Faq {...props} />
      <Closing {...props} />
    </>
  );
}

import Link from "next/link";
import { localizeHref, t, type Locale } from "@orvistra/content";
import { StepsBar } from "@orvistra/ui/app/steps-bar";
import { Button } from "@orvistra/ui/ui/button";
import { copyFor } from "@/copy";
import { readChosenPlan } from "@/lib/chosen-plan";
import { getPackages } from "@/lib/content";
import { dashboardLinks } from "@/lib/dashboard";
import { PlanCustomize } from "./plan-customize";

/**
 * The step after a package's card (docs/features/billing/customize-a-plan.md): the plan from the
 * address, what can be added to it and the total, then the account. The address only says what was
 * chosen; what is on sale and every amount are the API's. Says why when the choice cannot be bought.
 */
export async function PlanPage({ locale, params }: { locale: Locale; params: URLSearchParams }) {
  const copy = copyFor(locale).planPage;
  const { text: pricing, packages, vatNote, subscriptionsOpen } = await getPackages();
  const chosen = readChosenPlan(params);
  const pkg = chosen && packages.find((each) => each.key === chosen.packageKey && each.prices.some((price) => price.period === chosen.period));
  // The address was opened with nothing chosen, or with what is not on sale (any more).
  const why = !subscriptionsOpen ? copyFor(locale).plansClosed.note : !params.has("plan") ? copy.chooseFirst : !pkg || !pricing ? copy.refused : null;
  const start = localizeHref("#start", locale);
  const dashboard = dashboardLinks(locale);

  return (
    <section className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-10 md:py-14">
      {!why && <StepsBar className="max-w-md" label={copy.steps.label} steps={[copy.steps.plan, copy.steps.account, copy.steps.pay]} current={0} done={copy.steps.done} />}
      <div className="flex max-w-[640px] flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-[-0.02em] md:text-4xl">{copy.title}</h1>
        <p className="text-lg text-muted-foreground">{why ?? copy.intro}</p>
      </div>
      {why || !pkg || !chosen || !pricing ? (
        <Button asChild className="h-11 self-start rounded-[10px] px-6 font-semibold">
          <Link href={localizeHref("#pricing", locale)}>{copy.seePlans}</Link>
        </Button>
      ) : (
        <PlanCustomize
          locale={locale}
          pkg={pkg}
          packages={packages}
          first={chosen}
          pricing={pricing}
          vatNote={vatNote ? t(vatNote, locale) : null}
          copy={copy}
          signUp={dashboard?.signUp ?? start}
          signIn={dashboard?.signIn ?? null}
        />
      )}
    </section>
  );
}

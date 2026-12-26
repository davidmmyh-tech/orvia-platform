import { formatNumber, periodDiscount } from "@orvistra/content";
import { type PackageFact, packageFacts } from "@orvistra/content/billing";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useState } from "react";
import { type ChosenPlan, chosenPlanSearch } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { MB } from "@/lib/limits";
import type { BillingPeriod, PublicPackages } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";

/** A card shows this many lines of what it includes; the rest open in place. */
const FACTS_SHOWN = 6;

/** What a package includes: its first lines, and the rest opened in place. */
function Facts({ lines }: { lines: { key: string; text: string }[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  // One line over the limit is shown rather than hidden behind a button.
  const long = lines.length > FACTS_SHOWN + 1;
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label={t("billing.limits.title")} className="flex flex-col gap-2 text-sm">
        {(long && !open ? lines.slice(0, FACTS_SHOWN) : lines).map((line) => (
          <li key={line.key} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
            {line.text}
          </li>
        ))}
      </ul>
      {long && (
        <Button variant="link" size="sm" className="h-auto self-start p-0" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t("billing.plans.facts.less") : t("billing.plans.facts.all", { count: lines.length })}
        </Button>
      )}
    </div>
  );
}

type Props = {
  accountId: string;
  pkg: PublicPackages["packages"][number];
  period: BillingPeriod;
  /** The live plan, at this period. */
  current: boolean;
  /** The plan it changes to with the next payment. */
  next: boolean;
  /** Nothing can be bought or changed now; the page says why. */
  blocked: boolean;
  /** What was added before looking for another package: it goes along. */
  carry?: ChosenPlan;
};

/** One package on the plans page: its name, price and what it includes, and one button, to customising it. UI only. */
export function PlanCard({ accountId, pkg, period, current, next, blocked, carry }: Props) {
  const { t, locale } = useT();
  const { money, text } = useBillingFormat();
  const price = pkg.prices.find((each) => each.period === period);
  const discount = periodDiscount(pkg.prices, period);
  const mine = current || next;

  /** One thing a package includes, in words: the same list the landing's cards show (packageFacts). */
  const factText = (fact: PackageFact): string => {
    switch (fact.kind) {
      case "marketing":
      case "ownDomain":
        return t(`billing.plans.fact.${fact.kind}`);
      case "websites":
      case "customDesigns":
        return t(`billing.plans.fact.${fact.kind}`, { count: fact.count });
      case "rollover":
        return t("billing.plans.fact.rollover", { count: formatNumber(fact.cap, locale) });
      default:
        return t("billing.plans.fact.limit", {
          name: t(`billing.limits.${fact.kind}`),
          value: fact.max === null ? t("billing.limits.unlimited") : fact.kind === "storageMb" ? formatFileSize(fact.max * MB, locale) : formatNumber(fact.max, locale),
        });
    }
  };

  return (
    <Card>
      <CardContent className="flex h-full flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">{text(pkg.name)}</h2>
          {current && <Badge variant="ok">{t("billing.plans.current")}</Badge>}
          {next && <Badge variant="info">{t("billing.plans.next")}</Badge>}
        </div>
        <p className="text-muted-foreground">{text(pkg.description)}</p>
        {price ? (
          <p className="text-2xl font-semibold">
            {money(price.amount, price.currency)} <span className="text-sm font-normal text-muted-foreground">{t(`billing.per.${period}`)}</span>
          </p>
        ) : (
          <p className="text-muted-foreground">{t("billing.plans.notOffered")}</p>
        )}
        {discount && <Badge variant="ok">{t("billing.plans.save", { percent: discount.percent })}</Badge>}
        <Facts lines={packageFacts(pkg).map((fact) => ({ key: fact.kind, text: factText(fact) }))} />
        {price && !blocked && (
          <Button asChild className="mt-auto w-full" variant={mine ? "outline" : "default"}>
            <Link to="/accounts/$accountId/billing/customize" params={{ accountId }} search={mine ? {} : chosenPlanSearch({ ...carry, packageKey: pkg.key, period })}>
              {mine ? t("billing.customize.title") : t("billing.plans.choose", { package: text(pkg.name) })}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

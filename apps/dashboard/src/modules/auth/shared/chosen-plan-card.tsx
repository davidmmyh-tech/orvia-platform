import { ApiError } from "@orvistra/api-client";
import { formatMoney } from "@orvistra/content";
import { StepsBar } from "@orvistra/ui/app/steps-bar";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { useExtraText } from "@/lib/use-extra-text";
import { planHref } from "@/lib/website";
import { quoteChosenPlan } from "./auth.service";

/** Which step of getting a plan signing up or in is: "Plan, Account, Pay". UI only. */
export function PlanSteps() {
  const { t } = useT();
  return <StepsBar label={t("billing.steps.label")} steps={[t("billing.steps.plan"), t("billing.steps.account"), t("billing.steps.pay")]} current={1} done={t("billing.steps.done")} />;
}

/**
 * The plan chosen on the landing and what it comes to, beside signing up or in
 * (sign-up-and-sign-in.md, A plan chosen first). The amount is the API's, asked now: an address
 * that was changed, or a plan not on sale any more, is said calmly and stops nobody signing up.
 */
export function ChosenPlanCard({ chosen }: { chosen: ChosenPlan }) {
  const { t, locale } = useT();
  const extra = useExtraText();
  const quote = useQuery({ queryKey: ["packages", "quote", chosen], queryFn: ({ signal }) => quoteChosenPlan(chosen, signal), retry: false });
  const refused = quote.error instanceof ApiError && quote.error.status < 500;
  const { data } = quote;
  const extras = data ? [extra.places("workspaces", data.workspaces.count), extra.places("websites", data.websites.count), extra.credits(data.aiCredits.credits)].filter((text) => text !== null) : [];

  return (
    <section aria-label={t("auth.chosen.title")} className="space-y-2 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-medium text-muted-foreground">{t("auth.chosen.title")}</h2>
        <a href={planHref(locale, chosen)} className="text-[13px] font-semibold text-brand-text underline-offset-4 hover:underline">
          {t("auth.chosen.change")}
        </a>
      </div>
      {quote.isPending && <p role="status">{t("auth.chosen.loading")}</p>}
      {data && (
        <>
          <div className="flex items-baseline justify-between gap-3 font-semibold">
            <p>
              {t("billing.customize.planLine", { package: data.name[locale], period: t(`billing.period.${data.period}`) })}
            </p>
            <p className="shrink-0 tabular-nums">{formatMoney(data.total, data.currency, locale)}</p>
          </div>
          {extras.length > 0 && <p className="text-sm text-muted-foreground">{new Intl.ListFormat(locale).format(extras)}</p>}
        </>
      )}
      {refused && <p className="text-sm">{t("auth.chosen.refused")}</p>}
      {quote.error && !refused && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {t("auth.chosen.failed")}
          <Button type="button" variant="outline" size="sm" onClick={() => quote.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
    </section>
  );
}

import Link from "next/link";
import { Check } from "lucide-react";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { getPricing, localizeHref, t, type Locale } from "@orvia/content";

/**
 * Async server component: fetches pricing on the server (at build time for the
 * static export) and renders it into the HTML. No client-side fetch.
 */
export async function PricingSection({ locale }: { locale: Locale }) {
  const pricing = await getPricing();
  const format = new Intl.NumberFormat(locale === "ar" ? "ar" : "en", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  return (
    <section id="pricing" className="border-t border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">
        <div className="flex max-w-[640px] flex-col gap-3.5">
          <h2 className="font-display text-4xl font-bold leading-[1.15] tracking-[-0.03em] md:text-[44px]">
            {t(pricing.title, locale)}
          </h2>
          <p className="text-lg leading-relaxed text-muted-foreground">{t(pricing.subtitle, locale)}</p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {pricing.plans.map((plan) => (
            <Card
              key={plan.id}
              className={`flex flex-col rounded-[20px] shadow-none ${
                plan.highlighted ? "border-2 border-brand" : "border-border"
              }`}
            >
              <CardHeader className="gap-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="font-display text-xl">{t(plan.name, locale)}</CardTitle>
                  {plan.highlighted && (
                    <Badge className="rounded-full bg-chip-bg text-chip-fg hover:bg-chip-bg">
                      {t(pricing.badge, locale)}
                    </Badge>
                  )}
                </div>
                <CardDescription>{t(plan.description, locale)}</CardDescription>
                <p className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-bold">{format.format(plan.price)}</span>
                  <span className="text-sm text-muted-foreground">{t(plan.period, locale)}</span>
                </p>
              </CardHeader>
              <CardContent className="flex-1">
                <ul className="flex flex-col gap-2.5">
                  {plan.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-2 text-[15px]">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                      {t(feature, locale)}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>
                <Button
                  asChild
                  variant={plan.highlighted ? "default" : "outline"}
                  className={`h-11 w-full rounded-[10px] font-semibold ${
                    plan.highlighted ? "bg-brand text-white hover:bg-brand/90" : ""
                  }`}
                >
                  <Link href={localizeHref("#start", locale)}>{t(plan.cta, locale)}</Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

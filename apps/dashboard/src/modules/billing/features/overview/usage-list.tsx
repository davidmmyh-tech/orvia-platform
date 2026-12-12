import { formatNumber } from "@orvia/content";
import { useT } from "@/lib/i18n";
import type { Usage } from "../../shared/billing.service";

/** Each limit with what is in use: "2 of 3", "Unlimited". AI credits show their limit until they are counted. UI only. */
export function UsageList({ usage }: { usage: Usage }) {
  const { t, locale } = useT();
  const n = (value: number) => formatNumber(value, locale);
  return (
    <div className="space-y-2">
      <h2 className="font-semibold">{t("billing.usage.title")}</h2>
      {usage.plan === "none" && <p className="text-muted-foreground">{t("billing.usage.none")}</p>}
      <dl className="grid gap-2 sm:grid-cols-3">
        {usage.features.map((row) => {
          const { limit, used } = row;
          let value: string;
          if (!limit) value = used === null ? "—" : n(used);
          else if (limit.unlimited) value = used === null ? t("billing.limits.unlimited") : t("billing.usage.unlimited", { used: n(used) });
          else value = used === null ? n(limit.max ?? 0) : t("billing.usage.of", { used: n(used), max: n(limit.max ?? 0) });
          return (
            <div key={row.feature} className="rounded-md border p-3">
              <dt className="text-[13px] text-muted-foreground">{t(`billing.limits.${row.feature}`)}</dt>
              <dd className="font-semibold">{value}</dd>
              {row.overridden && <dd className="text-[13px] text-muted-foreground">{t("billing.usage.override")}</dd>}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

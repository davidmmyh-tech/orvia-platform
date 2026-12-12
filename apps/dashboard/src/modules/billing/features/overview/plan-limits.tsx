import { formatNumber } from "@orvia/content";
import { useT } from "@/lib/i18n";

type Limit = { unlimited: boolean; max?: number | null };
const KEYS = ["users", "workspaces", "aiCredits"] as const;

/** What the paid period includes, from its snapshot: later price or limit edits never change it. */
export function PlanLimits({ limits }: { limits: Record<string, unknown> }) {
  const { t, locale } = useT();
  return (
    <div className="space-y-2">
      <h2 className="font-semibold">{t("billing.limits.title")}</h2>
      <dl className="grid gap-2 sm:grid-cols-3">
        {KEYS.map((key) => {
          const limit = limits[key] as Limit | undefined;
          if (!limit) return null;
          return (
            <div key={key} className="rounded-md border p-3">
              <dt className="text-[13px] text-muted-foreground">{t(`billing.limits.${key}`)}</dt>
              <dd className="font-semibold">
                {limit.unlimited
                  ? t("billing.limits.unlimited")
                  : formatNumber(limit.max ?? 0, locale)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

import { formatNumber } from "@orvistra/content";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { useT } from "@/lib/i18n";
import type { Credits, Usage } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";

/** Each limit with what is in use: "2 of 3", "Unlimited", what add-ons added; then the AI credits left. UI only. */
export function UsageList({ usage }: { usage: Usage }) {
  const { t, locale } = useT();
  const n = (value: number) => formatNumber(value, locale);
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">{t("billing.usage.title")}</h2>
      {usage.plan === "none" && <p className="text-muted-foreground">{t("billing.usage.none")}</p>}
      {usage.plan !== "none" && (
        <p className="text-muted-foreground">
          {t(usage.includesMarketing ? "billing.usage.marketing.yes" : "billing.usage.marketing.no")}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {usage.features.map((row) => {
          const { limit, used } = row;
          let value: string;
          if (limit.unlimited)
            value =
              used === null
                ? t("billing.limits.unlimited")
                : t("billing.usage.unlimited", { used: n(used) });
          else
            value =
              used === null
                ? n(limit.max ?? 0)
                : t("billing.usage.of", { used: n(used), max: n(limit.max ?? 0) });
          const notes = [
            row.overridden && t("billing.usage.override"),
            row.addOns > 0 && t("billing.usage.addOns", { count: n(row.addOns) }),
            row.gifts > 0 && t("billing.usage.gifts", { count: n(row.gifts) }),
            row.feature === "storageMb" &&
              !limit.unlimited &&
              usage.storage.baseBytes > 0 &&
              t("billing.usage.base", { size: formatFileSize(usage.storage.baseBytes, locale) }),
          ].filter(Boolean);
          return (
            <StatCard
              key={row.feature}
              label={t(`billing.limits.${row.feature}`)}
              value={value}
              hint={
                notes.length ? notes.map((note) => <p key={String(note)}>{note}</p>) : undefined
              }
            />
          );
        })}
      </div>
      <CreditsBlock credits={usage.credits} monthly={usage.plan !== "none"} />
      {usage.gifts.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">{t("billing.gifts.title")}</h3>
          <p className="text-muted-foreground">{t("billing.gifts.intro")}</p>
          <ul className="space-y-2">
            {usage.gifts.map((gift) => (
              <li key={gift.id} className="rounded-lg border border-border px-4 py-3">
                <p className="font-medium">
                  {t(`billing.gift.${gift.feature}`, { count: n(gift.quantity) })}
                </p>
                {gift.message && (
                  <p className="text-muted-foreground" dir="auto">
                    {gift.message}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The AI credits left: this month's (with when they reset), on a plan only, and the balance that
 * never expires: packs, gifts and the free account's credits (billing/free-account.md).
 */
function CreditsBlock({ credits, monthly }: { credits: Credits; monthly: boolean }) {
  const { t, locale } = useT();
  const { date } = useBillingFormat();
  const n = (value: number) => formatNumber(value, locale);
  return (
    <div className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-2">
        {monthly && (
          <StatCard
            label={t("billing.credits.monthly")}
            value={
              credits.unlimited
                ? t("billing.limits.unlimited")
                : t("billing.credits.left", {
                    left: n(credits.monthly),
                    allowance: n(credits.allowance ?? 0),
                  })
            }
            hint={
              !credits.unlimited && credits.nextResetAt
                ? t("billing.credits.resets", { date: date(credits.nextResetAt) })
                : undefined
            }
          />
        )}
        <StatCard
          label={t("billing.credits.packs")}
          value={n(credits.packs)}
          hint={t(monthly ? "billing.credits.packsNote" : "billing.credits.packsNote.none")}
        />
      </div>
      {!credits.unlimited && (
        <p className="text-[13px] text-muted-foreground">{t("billing.credits.perAction")}</p>
      )}
    </div>
  );
}

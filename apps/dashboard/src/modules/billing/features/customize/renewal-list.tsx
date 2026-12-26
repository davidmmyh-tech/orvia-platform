import { errorKeyOf } from "@orvistra/api-client/form";
import { formatNumber } from "@orvistra/content";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import { useT } from "@/lib/i18n";
import type { Lines, Renewal, SlotFeature } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { useRenewal } from "./use-renewal";

/**
 * Giving places up, by name (billing/renewing-lines.md, What renews): each workspace, its website,
 * and the places not in use, with what will be locked and when. Saved at once. UI only.
 */
export function RenewalList({ accountId, lines, next, sites }: { accountId: string; lines: Lines; /** The next payment with what is being changed. */ next: Renewal; sites: boolean }) {
  const { t, locale } = useT();
  const { date } = useBillingFormat();
  const page = useRenewal(accountId, lines);
  const on = date(next.renewsAt);
  // The ticks as they are saved; who stays as the changes on this page would have it.
  const ticks = new Map((lines.renewal ?? next).workspaces.map((workspace) => [workspace.id, workspace]));
  const saved = (lines.renewal ?? next).slots;
  const free: SlotFeature[] = sites ? ["workspaces", "websites"] : ["workspaces"];

  return (
    <section aria-labelledby="renewal-list" className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div className="space-y-1">
        <h2 id="renewal-list" className="font-semibold">
          {t("billing.lines.renewal.title")}
        </h2>
        <p className="text-[13px] text-muted-foreground">{t("billing.lines.renewal.owner", { date: on })}</p>
      </div>
      {/* Kept above what the owner acts on, so a refusal moves nothing under the pointer. */}
      {page.error != null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t(errorKeyOf(page.error))}</AlertDescription>
        </Alert>
      )}
      <ul className="divide-y rounded-md border">
        {next.workspaces.map(({ id, name, stays, websiteOn, websiteStays }) => {
          const { keep, keepWebsite } = ticks.get(id) ?? { keep: true, keepWebsite: true };
          return (
            <li key={id} className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor={`keep-${id}`} className="font-medium">
                    {name}
                  </Label>
                  <p className="text-[13px] text-muted-foreground">{stays ? t("billing.lines.renewal.stays") : t("billing.lines.renewal.locks", { date: on })}</p>
                </div>
                <Switch id={`keep-${id}`} checked={keep} onCheckedChange={(next) => page.tick.mutate({ workspaceId: id, keep: next, keepWebsite })} />
              </div>
              {sites && (
                <div className="flex items-center justify-between gap-3 ps-4">
                  <Label htmlFor={`site-${id}`} className="font-normal">
                    {t("billing.lines.website.on")}
                  </Label>
                  <Switch id={`site-${id}`} size="sm" checked={websiteOn} disabled={page.website.isPending} onCheckedChange={(next) => page.website.mutate({ workspaceId: id, on: next })} />
                </div>
              )}
              {sites && websiteOn && (
                <div className="flex items-center justify-between gap-3 ps-4">
                  <Label htmlFor={`keep-site-${id}`} className="font-normal">
                    {websiteStays ? t("billing.lines.website.stays") : t("billing.lines.website.off", { date: on })}
                  </Label>
                  <Switch id={`keep-site-${id}`} size="sm" checked={keepWebsite} onCheckedChange={(next) => page.tick.mutate({ workspaceId: id, keep, keepWebsite: next })} />
                </div>
              )}
            </li>
          );
        })}
        {free
          .filter((feature) => saved[feature].free > 0)
          .map((feature) => (
            <li key={`free-${feature}`} className="flex items-center justify-between gap-3 p-3">
              <Label htmlFor={`renew-free-${feature}`} className="font-normal">
                {t(`billing.lines.renewal.free.${feature}`, { count: formatNumber(saved[feature].free, locale) })}
              </Label>
              <Switch
                id={`renew-free-${feature}`}
                checked={saved[feature].freeRenewing > 0}
                disabled={page.freeSlots.isPending}
                onCheckedChange={(renew) => page.freeSlots.mutate({ feature, renew })}
              />
            </li>
          ))}
      </ul>
    </section>
  );
}

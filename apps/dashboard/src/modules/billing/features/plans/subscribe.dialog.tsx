import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { formatNumber } from "@orvistra/content";
import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { BillingPeriod, Subscription } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { MAX_SLOTS } from "./first-purchase.rules";
import { useFirstPurchase } from "./use-first-purchase";
import { useSubscribe } from "./use-subscribe";

type Props = {
  accountId: string;
  packageId: string;
  packageName: string;
  period: BillingPeriod;
  price: string;
  /** A live plan: the choice applies at its renewal, on `renewsOn`. */
  renewsOn: string | null;
  simulated: boolean;
  vatNote: string | null;
  /** Open on arrival: the package and period chosen on the landing. */
  startOpen?: boolean;
  onDone: (subscription: Subscription) => void;
};

/** Confirms the price and period before paying, or before switching at renewal. Cannot close while it waits. UI only. */
export function SubscribeDialog({
  accountId,
  packageId,
  packageName,
  period,
  price,
  renewsOn,
  simulated,
  vatNote,
  startOpen = false,
  onDone,
}: Props) {
  const { t, locale } = useT();
  const { money } = useBillingFormat();
  const [open, setOpen] = useState(startOpen);
  const switching = renewsOn != null;
  // A first purchase is the plan and the slots bought with it, as the API quotes them.
  const first = useFirstPurchase(accountId, packageId, period, open && !switching);
  const quote = switching ? undefined : first.quote.data;
  const total = quote ? money(quote.total, quote.currency) : price;
  const offer = (feature: "workspaces" | "websites") =>
    quote?.linesOpen
      ? quote.offers.find((o) => o.feature === feature && !o.unavailable)
      : undefined;
  const each = (feature: "workspaces" | "websites") =>
    t("billing.first.each", {
      price: money(offer(feature)?.amount ?? 0, quote?.currency ?? "EGP"),
    });
  const kinds = (["workspaces", "websites"] as const).filter(
    (feature) => offer(feature) && (feature === "workspaces" || first.sites),
  );
  const { submit, pending, error, reset } = useSubscribe(accountId, switching, (subscription) => {
    setOpen(false);
    onDone(subscription);
  });
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) {
      reset();
      first.reset();
    }
    setOpen(next);
  };
  const periodText = t(`billing.period.${period}`);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="w-full">
          {switching ? t("billing.plans.switch") : t("billing.plans.subscribe")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {switching
              ? t("billing.switch.title", { package: packageName })
              : t("billing.confirm.title", { package: packageName })}
          </DialogTitle>
          <DialogDescription>
            {switching
              ? t("billing.switch.body", {
                  date: renewsOn,
                  package: packageName,
                  period: periodText,
                  price,
                })
              : t("billing.confirm.body", { price, period: periodText })}
          </DialogDescription>
        </DialogHeader>
        {!switching && first.quote.isPending && (
          <Loader label={t("billing.first.loading")} className="min-h-24 justify-center" />
        )}
        {!switching && first.quote.error != null && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              {t(errorKeyOf(first.quote.error))}
              <Button variant="outline" size="sm" onClick={() => first.quote.refetch()}>
                {t("common.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {quote && (kinds.length > 0 || quote.workspaces.some((w) => !w.stays)) && (
          <div className="space-y-4">
            <p className="text-[13px] text-muted-foreground">
              {quote.covered.workspaces === null
                ? t("billing.lines.covered.unlimited")
                : t("billing.first.inUse", {
                    used: formatNumber(quote.workspaces.length, locale),
                    covered: formatNumber(quote.covered.workspaces, locale),
                  })}
              {quote.slotsToKeepAll > 0 &&
                ` ${t("billing.first.keepAll", { count: formatNumber(quote.slotsToKeepAll, locale) })}`}
            </p>
            {kinds.map((feature) => (
              <Field
                key={feature}
                id={`first-${feature}`}
                label={t(`billing.first.slots.${feature}`)}
                hint={each(feature)}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_SLOTS}
                  className="w-32"
                  value={first.extras[feature]}
                  onChange={(event) => first.setSlots(feature, event.target.valueAsNumber)}
                  {...fieldAria(`first-${feature}`, { hint: each(feature) })}
                />
              </Field>
            ))}
            {quote.workspaces.some((w) => !w.stays) && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t("billing.first.keep")}</legend>
                <ul className="divide-y rounded-md border">
                  {quote.workspaces.map((workspace) => (
                    <li key={workspace.id} className="flex items-center gap-3 p-3">
                      <Checkbox
                        id={`first-keep-${workspace.id}`}
                        checked={workspace.stays}
                        onCheckedChange={(keep) => first.setKeep(workspace.id, keep === true)}
                      />
                      <Label htmlFor={`first-keep-${workspace.id}`} className="font-normal">
                        {workspace.name}
                      </Label>
                      <span className="ms-auto text-[13px] text-muted-foreground">
                        {workspace.stays ? t("billing.first.stays") : t("billing.first.locks")}
                      </span>
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
            <dl className="space-y-1">
              <div className="flex justify-between gap-3">
                <dt>{packageName}</dt>
                <dd className="tabular-nums">{money(quote.planAmount, quote.currency)}</dd>
              </div>
              {quote.lines.map((line, index) => (
                <div key={index} className="flex justify-between gap-3">
                  <dt>
                    {line.feature ? t(`billing.lines.paid.${line.feature}`) : ""}
                    <span className="text-muted-foreground">
                      {` · ${line.workspaceName ?? t("billing.lines.free")}`}
                    </span>
                  </dt>
                  <dd className="tabular-nums">{money(line.amount, quote.currency)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t pt-2 font-semibold">
                <dt>{t("billing.first.total")}</dt>
                <dd className="tabular-nums">{total}</dd>
              </div>
            </dl>
          </div>
        )}
        {vatNote && <p className="text-[13px] text-muted-foreground">{vatNote}</p>}
        {simulated && !switching && (
          <Alert variant="warning">
            <AlertDescription>{t("billing.confirm.test")}</AlertDescription>
          </Alert>
        )}
        {error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            loading={pending}
            disabled={!switching && first.quote.isFetching}
            onClick={() => submit(switching ? { packageId, period } : first.choice)}
          >
            {switching ? t("billing.plans.switch") : t("billing.confirm.pay", { price: total })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { amountOf } from "@orvistra/content";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { PlanCustomizer, type PlanItem, PlanItems, PlanPayments } from "@orvistra/ui/app/plan-customizer";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { type ReactNode, useId } from "react";
import { errorText } from "@/lib/error-text";
import { money, PERIOD_LABELS } from "../../shared/billing-labels";
import type { PlanQuote, PublicPackage } from "../../shared/billing.service";
import { EXTRA_FEATURES, type ExtraFeature } from "./give-plan.schema";
import { useGivePlan, usePlansToGive } from "./use-give-plan";

type Props = { accountId: string; back: ReactNode; onGiven: () => void };

const ITEM_LABELS: Record<ExtraFeature, string> = { workspaces: "Extra workspaces", websites: "Extra websites", aiCredits: "Extra monthly credits" };

/** Staff give an account a plan, free, with everything an owner could add to it (given-plans.md). UI only; see useGivePlan. */
export function GivePlanPage({ accountId, back, onGiven }: Props) {
  const { packages, billing } = usePlansToGive(accountId);
  const failed = packages.error ?? billing.error;
  const live = billing.data?.subscription && billing.data.subscription.status !== "canceled";
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {back}
        <h1 className="font-display text-2xl font-semibold">Give a plan</h1>
        <p className="max-w-2xl text-muted-foreground">
          The account gets the plan now and pays nothing. When it ends, the owner pays the normal price to keep it, or it stops like any other plan. Nothing is deleted.
        </p>
      </div>
      {failed ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {errorText(failed)}
            <Button variant="outline" size="sm" onClick={() => void (packages.isError ? packages : billing).refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : !packages.data || !billing.data ? (
        <Loader label="Loading packages" className="min-h-60 justify-center" />
      ) : live ? (
        <Alert>
          <AlertDescription>This account already has a plan, or one waiting for its first payment. You can give credits, workspaces and more on top of it under Gifts, on the account&apos;s page.</AlertDescription>
        </Alert>
      ) : packages.data.packages.length === 0 ? (
        <Alert>
          <AlertDescription>No package is on sale. Publish one under Packages first.</AlertDescription>
        </Alert>
      ) : (
        <Choose accountId={accountId} packages={packages.data.packages} onGiven={onGiven} />
      )}
    </div>
  );
}

function Choose({ accountId, packages, onGiven }: { accountId: string; packages: PublicPackage[]; onGiven: () => void }) {
  const page = useGivePlan(accountId, packages, onGiven);
  const { pkg, period, extras, quote, settled, form } = page;
  const { errors } = form.formState;
  const data = quote.data;
  const currency = pkg.prices[0]!.currency;
  // Before the first answer there is no amount: never one this page worked out.
  const amount = (value: number | undefined) => (value === undefined ? "…" : money(value, currency));
  const chosen = (feature: ExtraFeature) => {
    const count = feature === "aiCredits" ? extras.aiCredits * (pkg.extras.aiCredits?.credits ?? 0) : extras[feature];
    return count > 0 ? `+${count.toLocaleString("en")}${feature === "aiCredits" ? " credits a month" : ""}` : null;
  };
  // What the package does not offer, or the API says is not for this account, is not on the page.
  const offered = EXTRA_FEATURES.filter((feature) => pkg.extras[feature] && !data?.offers.find((offer) => offer.feature === feature)?.unavailable);
  const items = offered.map((feature): PlanItem => {
    const shared = { id: `give-${feature}`, label: ITEM_LABELS[feature], chosen: chosen(feature), disabled: page.giving };
    if (feature === "aiCredits") {
      const { monthlyPrice, credits, max } = pkg.extras.aiCredits!;
      return { ...shared, price: `Normally ${money(monthlyPrice, currency)} a month for each ${credits.toLocaleString("en")}`, value: extras.aiCredits * credits, max: max * credits, step: credits, onChange: (value) => page.setCount(feature, value / credits) };
    }
    const { monthlyPrice, max } = pkg.extras[feature]!;
    const covered = data?.covered[feature];
    return { ...shared, price: `Normally ${money(monthlyPrice, currency)} a month each`, note: covered ? `The package covers ${covered.toLocaleString("en")}.` : null, value: extras[feature], max, onChange: (value) => page.setCount(feature, value) };
  });

  return (
    // Not a <form>: Enter in a number field settles that number, and must never give the plan.
    <PlanCustomizer
      summaryTitle="What you're giving"
      summary={
        <PlanPayments
          busy={!settled}
          payments={[
            {
              id: "worth",
              title: "What the owner would pay",
              lines: [
                { id: "plan", label: `${pkg.name.en}, ${PERIOD_LABELS[period]}`, amount: amount(data?.planAmount) },
                ...EXTRA_FEATURES.filter((feature) => extras[feature] > 0).map((feature) => ({ id: feature, label: `${ITEM_LABELS[feature]}: ${chosen(feature)}`, amount: amount(data && amountOf(data.lines, feature)) })),
              ],
              total: { label: "Normal price", amount: amount(data?.total) },
            },
          ]}
        />
      }
      total={{ label: "The account pays", amount: money(0, currency), note: "No receipt is made and nothing is added to revenue." }}
      action={
        <div className="space-y-3">
          <FormError error={errors.root} />
          <Button className="w-full" loading={page.giving} disabled={!settled} onClick={() => void page.submit()}>
            Give this plan
          </Button>
        </div>
      }
    >
      <div className="flex flex-wrap gap-4 rounded-2xl border border-border bg-card p-5">
        <Pick label="Package" value={pkg.id} options={packages.map((each) => ({ value: each.id, label: each.name.en }))} disabled={page.giving} onChange={page.setPackage} />
        <Pick label="For how long" value={period} options={page.periods.map((each) => ({ value: each, label: PERIOD_LABELS[each] }))} disabled={page.giving} onChange={page.setPeriod} />
      </div>
      {items.length > 0 && <PlanItems items={items} less="Less" more="More" />}
      {quote.error != null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {errorText(quote.error)}
            <Button variant="outline" size="sm" onClick={() => void quote.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {data?.workspaces.some((workspace) => !workspace.stays) && <WhoStays quote={data} disabled={page.giving} onKeep={page.setKeep} />}
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <Field id="give-reason" label="Reason (for the audit record)" hint="The customer never sees it." error={errors.reason}>
          <Textarea {...fieldAria("give-reason", { hint: "set", error: errors.reason })} {...form.register("reason")} />
        </Field>
        <Field id="give-message" label="Message to the owner (optional)" hint="Added to the email that tells them, as written." error={errors.message}>
          <Textarea {...fieldAria("give-message", { hint: "set", error: errors.message })} {...form.register("message")} />
        </Field>
      </div>
    </PlanCustomizer>
  );
}

function Pick<T extends string>({ label, value, options, disabled, onChange }: { label: string; value: T; options: { value: T; label: string }[]; disabled: boolean; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div className="min-w-48 flex-1 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as T)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Fewer places than workspaces in use: which stay, by name, and that the rest are locked. */
function WhoStays({ quote, disabled, onKeep }: { quote: PlanQuote; disabled: boolean; onKeep: (workspaceId: string, keep: boolean) => void }) {
  return (
    <fieldset className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <legend className="sr-only">Which workspaces stay</legend>
      <div className="space-y-1">
        <p className="font-semibold">Which workspaces stay</p>
        <p className="text-[13px] text-muted-foreground">
          The plan has room for fewer workspaces than the account uses. The rest are locked, not deleted.
          {quote.slotsToKeepAll > 0 && ` To keep all of them, add ${quote.slotsToKeepAll} extra.`}
        </p>
      </div>
      <ul className="divide-y rounded-md border">
        {quote.workspaces.map((workspace) => (
          <li key={workspace.id} className="flex flex-wrap items-center gap-3 p-3">
            <Checkbox id={`give-keep-${workspace.id}`} checked={workspace.stays} disabled={disabled} onCheckedChange={(keep) => onKeep(workspace.id, keep === true)} />
            <Label htmlFor={`give-keep-${workspace.id}`} className="font-normal">
              {workspace.name}
            </Label>
            <span className="ms-auto text-[13px] text-muted-foreground">{workspace.stays ? "Stays" : "Will be locked"}</span>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

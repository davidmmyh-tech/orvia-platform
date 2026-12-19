import { errorText } from "@/lib/error-text";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { formatMoney } from "@orvistra/content";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";
import type { AddOnPricesState } from "../../shared/packages.service";
import { Section, SectionButtons, Summary } from "../../shared/section";
import { ADD_ON_FEATURES, LINE_FEATURES, REGIONS } from "./add-on-prices.schema";
import { useAddOnPrices } from "./use-add-on-prices";

const FEATURE = {
  users: "One extra person",
  // No longer sold once: the label stays for sales made before extra workspaces became renewing lines.
  workspaces: "One extra workspace (sold before lines)",
  aiCredits: "One AI credit pack",
} as const;
const LINE = {
  workspaces: "One extra workspace, a month",
  websites: "One workspace's website, a month",
} as const;
const REGION = { egypt: "Egypt (EGP)", global: "Global (USD)" } as const;
const CURRENCY = { egypt: "EGP", global: "USD" } as const;
const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/**
 * Add-on prices for every package (billing/add-ons-and-credits.md), and the numbers to watch.
 * Buying opens with the flag add_ons. Staff admins only (the route and the API check).
 */
export function AddOnPricesPage({ back }: { back: ReactNode }) {
  const page = useAddOnPrices();
  const { state, saved } = page;

  if (state.isError) {
    return (
      <div className="space-y-4">
        {back}
        <Alert variant="destructive">
          <AlertDescription>{errorText(state.error)}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!state.data) {
    return (
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows columns={3} />
        </TableBody>
      </Table>
    );
  }
  const errors = page.form.formState.errors;
  const price = (amount: number | null, region: (typeof REGIONS)[number]) =>
    amount === null ? "Not sold" : formatMoney(amount, CURRENCY[region], "en");

  return (
    <section className="space-y-6">
      {back}
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Add-ons</h1>
        {saved && (
          <p className="text-sm text-muted-foreground">{`Last saved ${dateTime.format(new Date(saved.updatedAt))}${saved.updatedBy ? ` by ${saved.updatedBy}` : ""}`}</p>
        )}
      </div>
      <Alert>
        <AlertDescription>
          Owners buy extra people and AI credit packs once; they stay on the account. An extra
          workspace and a workspace's website renew with the plan: priced per month, charged for
          the plan's own period, and for the days left when bought inside one. Prices apply to
          purchases and renewals from now. Buying is open while the flag add_ons is on; websites
          also need the flag sites.
        </AlertDescription>
      </Alert>
      <Numbers data={state.data} />
      <Section
        title="Prices"
        open={page.editing}
        locked={false}
        onEdit={page.edit}
        summary={
          saved && (
            <Summary
              rows={[
                ...ADD_ON_FEATURES.map((f): [string, ReactNode] => [
                  FEATURE[f],
                  REGIONS.map((r) => `${REGION[r]}: ${price(saved.prices[f][r], r)}`).join(" · "),
                ]),
                [
                  "Credits in a pack",
                  saved.creditPackSize === null
                    ? "Not set"
                    : saved.creditPackSize.toLocaleString("en"),
                ],
                ...LINE_FEATURES.map((f): [string, ReactNode] => [
                  LINE[f],
                  REGIONS.map((r) => `${REGION[r]}: ${price(saved.linePrices[f][r], r)}`).join(
                    " · ",
                  ),
                ]),
              ]}
            />
          )
        }
      >
        <form className="space-y-5" onSubmit={page.submit} noValidate>
          <FormError error={errors.root} />
          {!saved && (
            <p className="text-sm text-muted-foreground">
              Not set up yet, so nothing can be bought. Leave a price empty to not sell it in that
              region.
            </p>
          )}
          {ADD_ON_FEATURES.map((f) => (
            <fieldset key={f} className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">{FEATURE[f]}</legend>
              {REGIONS.map((r) => (
                <TextField
                  key={r}
                  id={`add-on-${f}-${r}`}
                  label={REGION[r]}
                  inputMode="decimal"
                  dir="ltr"
                  error={errors[f]?.[r]}
                  {...page.form.register(`${f}.${r}`)}
                />
              ))}
            </fieldset>
          ))}
          <TextField
            id="add-on-pack-size"
            label="Credits in a pack"
            hint="The same in both regions."
            inputMode="numeric"
            dir="ltr"
            error={errors.packSize}
            {...page.form.register("packSize")}
          />
          {LINE_FEATURES.map((f) => (
            <fieldset key={f} className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">{LINE[f]}</legend>
              {REGIONS.map((r) => (
                <TextField
                  key={r}
                  id={`line-${f}-${r}`}
                  label={REGION[r]}
                  inputMode="decimal"
                  dir="ltr"
                  error={errors.lines?.[f]?.[r]}
                  {...page.form.register(`lines.${f}.${r}`)}
                />
              ))}
            </fieldset>
          ))}
          {saved ? (
            <SectionButtons pending={page.pending} onCancel={page.cancel} />
          ) : (
            <Button type="submit" loading={page.pending}>
              Save
            </Button>
          )}
        </form>
      </Section>
    </section>
  );
}

function Numbers({ data }: { data: AddOnPricesState }) {
  const total = (key: string) => (data.credits[key] ?? []).reduce((sum, n) => sum + n, 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["AI credits spent, 30 days", total("credits_spent")],
            ["AI work refused for credits, 30 days", total("credits_refused")],
            ["Accounts with no AI credits left", data.accountsAtZero],
          ] as [string, number][]
        ).map(([label, value]) => (
          <StatCard key={label} label={label} value={value.toLocaleString("en")} />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {(
          [
            ["Extra workspaces paid for", data.lines.workspaces.paid],
            ["Of those, stopping at renewal", data.lines.workspaces.stopping],
            ["Websites paid for", data.lines.websites.paid],
            ["Of those, stopping at renewal", data.lines.websites.stopping],
            ["Workspaces locked now", data.lines.lockedWorkspaces],
          ] as [string, number][]
        ).map(([label, value], index) => (
          <StatCard key={index} label={label} value={value.toLocaleString("en")} />
        ))}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Bought in 30 days</TableHead>
            <TableHead>Region</TableHead>
            <TableHead>Purchases</TableHead>
            <TableHead>Quantity</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.sales.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="text-muted-foreground">
                Nothing bought in the last 30 days.
              </TableCell>
            </TableRow>
          )}
          {data.sales.map((s) => (
            <TableRow key={`${s.feature}-${s.region}`}>
              <TableRowHeader>{FEATURE[s.feature]}</TableRowHeader>
              <TableCell>{REGION[s.region]}</TableCell>
              <TableCell>{s.purchases.toLocaleString("en")}</TableCell>
              <TableCell>{s.quantity.toLocaleString("en")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {data.totals.length > 0 && (
        <p className="text-sm text-muted-foreground">{`Paid in 30 days: ${data.totals.map((t) => formatMoney(t.amount, t.currency, "en")).join(" · ")}`}</p>
      )}
    </div>
  );
}

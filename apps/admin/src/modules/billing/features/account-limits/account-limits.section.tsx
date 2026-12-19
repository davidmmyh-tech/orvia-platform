import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useState } from "react";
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
import type { AccountLimits, CreditEntry, LimitValue } from "../../shared/billing.service";
import { when } from "../../shared/billing-labels";
import { AccountGifts } from "./account-gifts";
import {
  ClearOverrideDialog,
  FEATURE_LABELS,
  SetOverrideDialog,
  TrialEndDialog,
} from "./account-limits.dialogs";
import { useAccountLimits, useCreditLedger } from "./use-account-limits";

const PLAN_LABELS = { subscription: "Subscription", trial: "Trial", none: "No plan" } as const;
const KIND_LABELS = {
  monthly_reset: "Monthly reset",
  pack_bought: "Pack bought",
  pack_removed: "Pack refunded",
  spent: "Spent",
  held: "Held for an AI action",
  settled: "AI action settled",
  allowance_changed: "Trial allowance changed",
  gifted: "Gift from staff",
  gift_removed: "Gift taken back",
} as const;
const n = (value: number) => value.toLocaleString("en");
const signed = (value: number) => (value > 0 ? `+${n(value)}` : value === 0 ? "—" : n(value));
const limitText = (limit: LimitValue | null) =>
  limit === null ? "—" : limit.unlimited ? "Unlimited" : (limit.max ?? 0).toLocaleString("en");

/** One account's trial, usage against its limits, overrides, add-ons and AI credits, on its admin page (trial-and-limits.md, add-ons-and-credits.md). UI only. */
export function AccountLimitsSection({ accountId }: { accountId: string }) {
  const limits = useAccountLimits(accountId);
  if (limits.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(limits.error)}</AlertDescription>
      </Alert>
    );
  }
  const data = limits.data;
  const trial = data?.trial;
  const overrideOf = (feature: string) => data?.overrides.find((o) => o.feature === feature);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Plan limits</h2>
        {data && (
          <Badge variant={data.usage.plan === "none" ? "warn" : "info"}>
            {PLAN_LABELS[data.usage.plan]}
          </Badge>
        )}
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {trial
              ? `Trial of ${String(trial.days)} days: ${when(trial.startsAt)} to ${when(trial.endsAt)}${trial.replacedAt ? `, ended by the first payment ${when(trial.replacedAt)}` : ""}.`
              : "Never had a trial."}
          </p>
          {trial && !trial.replacedAt && (
            <TrialEndDialog accountId={accountId} endsAt={trial.endsAt} startsAt={trial.startsAt} />
          )}
        </div>
      )}
      <Table aria-busy={limits.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Feature</TableHead>
            <TableHead>In use</TableHead>
            <TableHead>Limit</TableHead>
            <TableHead>Add-ons</TableHead>
            <TableHead>Gifts</TableHead>
            <TableHead>Override</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {!data && <TableLoadingRows columns={7} />}
          {data?.usage.features.map((row) => {
            const override = overrideOf(row.feature);
            return (
              <TableRow key={row.feature}>
                <TableRowHeader>{FEATURE_LABELS[row.feature]}</TableRowHeader>
                <TableCell>
                  {row.used === null ? "Not counted yet" : row.used.toLocaleString("en")}
                </TableCell>
                <TableCell>{limitText(row.limit)}</TableCell>
                <TableCell>{row.addOns ? `+${n(row.addOns)}` : "—"}</TableCell>
                <TableCell>{row.gifts ? `+${n(row.gifts)}` : "—"}</TableCell>
                <TableCell>
                  {override
                    ? `${limitText(override.limit)}: ${override.reason}${override.setByName ? ` (${override.setByName}, ${when(override.setAt)})` : ""}`
                    : "—"}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <SetOverrideDialog accountId={accountId} feature={row.feature} />
                    {override && (
                      <ClearOverrideDialog accountId={accountId} feature={row.feature} />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {data && <AccountGifts
          accountId={accountId}
          gifts={data.gifts}
          unlimited={data.usage.features.filter((row) => row.limit?.unlimited).map((row) => row.feature)}
        />}
      {data && <Credits accountId={accountId} data={data} />}
    </div>
  );
}

/** The AI credit balances, add-ons bought, and the ledger on demand. */
function Credits({ accountId, data }: { accountId: string; data: AccountLimits }) {
  const [showLedger, setShowLedger] = useState(false);
  const ledger = useCreditLedger(accountId, showLedger);
  const credits = data.usage.credits;
  return (
    <div className="space-y-4">
      <h3 className="font-semibold">AI credits</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="This month"
          value={
            credits.unlimited
              ? "Unlimited"
              : `${n(credits.monthly)} of ${n(credits.allowance ?? 0)}`
          }
        />
        <StatCard label="From packs and gifts" value={n(credits.packs)} hint="Never expire" />
        <StatCard
          label="Next reset"
          value={credits.nextResetAt ? when(credits.nextResetAt) : "None: no plan"}
        />
      </div>
      {data.addOns.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Add-ons bought</h3>
          <ul className="space-y-1 text-sm">
            {data.addOns.map((a) => (
              <li key={a.id}>
                {`${n(a.quantity)} × ${FEATURE_LABELS[a.feature]}${a.credits ? ` (${n(a.credits)} credits)` : ""}, ${when(a.boughtAt)}`}
                {a.removedAt && (
                  <Badge variant="off" className="ms-2">{`Refunded ${when(a.removedAt)}`}</Badge>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {showLedger ? (
        <LedgerTable
          entries={ledger.entries}
          loading={ledger.isPending}
          more={ledger.hasNextPage ? () => void ledger.fetchNextPage() : null}
          loadingMore={ledger.isFetchingNextPage}
          error={ledger.error}
        />
      ) : (
        <Button variant="outline" size="sm" onClick={() => setShowLedger(true)}>
          Show the credit ledger
        </Button>
      )}
    </div>
  );
}

function LedgerTable({
  entries,
  loading,
  more,
  loadingMore,
  error,
}: {
  entries: CreditEntry[];
  loading: boolean;
  more: (() => void) | null;
  loadingMore: boolean;
  error: unknown;
}) {
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(error)}</AlertDescription>
      </Alert>
    );
  }
  return (
    <div className="space-y-2">
      <Table aria-busy={loading || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Change</TableHead>
            <TableHead>Monthly</TableHead>
            <TableHead>Packs</TableHead>
            <TableHead>Balances after</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && <TableLoadingRows columns={5} />}
          {!loading && entries.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-muted-foreground">
                No credit changes yet.
              </TableCell>
            </TableRow>
          )}
          {entries.map((e) => (
            <TableRow key={e.id}>
              <TableCell>{when(e.at)}</TableCell>
              <TableRowHeader>{KIND_LABELS[e.kind]}</TableRowHeader>
              <TableCell>{signed(e.monthlyDelta)}</TableCell>
              <TableCell>{signed(e.packsDelta)}</TableCell>
              <TableCell>{`${n(e.monthlyAfter)} monthly · ${n(e.packsAfter)} packs`}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {more && (
        <Button variant="outline" size="sm" loading={loadingMore} onClick={more}>
          Load older entries
        </Button>
      )}
    </div>
  );
}

import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvia/ui/ui/table";
import type { LimitValue } from "../../shared/billing.service";
import { when } from "../../shared/billing-labels";
import { ClearOverrideDialog, FEATURE_LABELS, SetOverrideDialog, TrialEndDialog } from "./account-limits.dialogs";
import { useAccountLimits } from "./use-account-limits";

const PLAN_LABELS = { subscription: "Subscription", trial: "Trial", none: "No plan" } as const;
const limitText = (limit: LimitValue | null) => (limit === null ? "—" : limit.unlimited ? "Unlimited" : (limit.max ?? 0).toLocaleString("en"));

/** One account's trial, usage against its limits, and overrides, on its admin page (trial-and-limits.md). UI only. */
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
        {data && <Badge variant={data.usage.plan === "none" ? "warn" : "info"}>{PLAN_LABELS[data.usage.plan]}</Badge>}
        {data && !data.usage.enforced && <Badge variant="off">Not enforced (flag plan_limits off)</Badge>}
      </div>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {trial
              ? `Trial of ${String(trial.days)} days: ${when(trial.startsAt)} to ${when(trial.endsAt)}${trial.replacedAt ? `, ended by the first payment ${when(trial.replacedAt)}` : ""}.`
              : "Never had a trial."}
          </p>
          {trial && !trial.replacedAt && <TrialEndDialog accountId={accountId} endsAt={trial.endsAt} startsAt={trial.startsAt} />}
        </div>
      )}
      <Table aria-busy={limits.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Feature</TableHead>
            <TableHead>In use</TableHead>
            <TableHead>Limit</TableHead>
            <TableHead>Override</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {!data && <TableLoadingRows columns={5} />}
          {data?.usage.features.map((row) => {
            const override = overrideOf(row.feature);
            return (
              <TableRow key={row.feature}>
                <TableRowHeader>{FEATURE_LABELS[row.feature]}</TableRowHeader>
                <TableCell>{row.used === null ? "Not counted yet" : row.used.toLocaleString("en")}</TableCell>
                <TableCell>{limitText(row.limit)}</TableCell>
                <TableCell>{override ? `${limitText(override.limit)}: ${override.reason}${override.setByName ? ` (${override.setByName}, ${when(override.setAt)})` : ""}` : "—"}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <SetOverrideDialog accountId={accountId} feature={row.feature} />
                    {override && <ClearOverrideDialog accountId={accountId} feature={row.feature} />}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { KIND_LABELS, notScheduledText, runLabel, runResult, runTone, settingText } from "../../shared/retention-format";
import { type RetentionRule, type RetentionRun, retentionQuery } from "../../shared/retention-queries";

type Props = {
  /** The action for one rule the daily run applies, e.g. its dry-run button. */
  action: (rule: RetentionRule) => ReactNode;
  /** A link to where retention is paused and resumed (the flags page). */
  pauseLink: ReactNode;
  /** What follows the rules, e.g. the run history. */
  children?: ReactNode;
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

function LastRun({ run }: { run: RetentionRun | null }) {
  if (!run) return <span className="text-sm text-muted-foreground">Never ran</span>;
  return (
    <div className="space-y-1">
      <Badge variant={runTone(run)}>{runLabel(run)}</Badge>
      <span className="block text-sm">{runResult(run)}</span>
      <span className="block text-sm text-muted-foreground">{dateFormat.format(new Date(run.startedAt))}</span>
    </div>
  );
}

/** Every retention rule, what it does and its last run. Admin only (the route and the API both check). */
export function RuleListPage({ action, pauseLink, children }: Props) {
  const retention = useQuery(retentionQuery);
  const overview = retention.data;

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Data retention</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          How long each kind of data is kept, and what each rule last removed. The rules are set in code and applied once a day. A dry run counts what a rule would remove now and changes nothing.
        </p>
      </div>

      {retention.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(retention.error)}</AlertDescription>
        </Alert>
      )}

      {overview?.paused && (
        <Alert variant="warning">
          <AlertTitle>Retention is paused</AlertTitle>
          <AlertDescription>
            The daily run deletes and clears nothing until it is resumed. Dry runs still work. {pauseLink}
          </AlertDescription>
        </Alert>
      )}

      {overview && !overview.paused && (
        <p className="text-sm text-muted-foreground">
          {overview.nextRunAt ? `Next daily run: ${dateFormat.format(new Date(overview.nextRunAt))}.` : "The daily run has no schedule yet: it is set when the worker starts."} {pauseLink}
        </p>
      )}

      <Table aria-busy={retention.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Rule</TableHead>
            <TableHead>Covers</TableHead>
            <TableHead>What happens</TableHead>
            <TableHead>Last run</TableHead>
            <TableHead>Check</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {retention.isPending && <TableLoadingRows columns={5} />}
          {overview?.rules.map((rule) => (
            <TableRow key={rule.id}>
              <TableRowHeader>
                <span className="block font-semibold" dir="ltr">
                  {rule.id}
                </span>
                <span className="block max-w-prose text-sm font-normal text-muted-foreground">{rule.description}</span>
              </TableRowHeader>
              <TableCell>
                <span className="block" dir="ltr">
                  {rule.target}
                </span>
                {rule.personalData && (
                  <Badge variant="warn" className="mt-1">
                    Personal data
                  </Badge>
                )}
              </TableCell>
              <TableCell>
                <Badge variant="outline">{KIND_LABELS[rule.kind]}</Badge>
                <span className="mt-1 block text-sm">{settingText(rule)}</span>
                {rule.kind === "keep" && <span className="mt-1 block max-w-prose text-sm text-muted-foreground">{rule.reason}</span>}
                {rule.legalBasis && <span className="mt-1 block max-w-prose text-sm text-muted-foreground">Basis: {rule.legalBasis}</span>}
              </TableCell>
              <TableCell>{rule.scheduled ? <LastRun run={rule.lastRun} /> : <span className="text-sm text-muted-foreground">{notScheduledText(rule)}</span>}</TableCell>
              <TableCell>{rule.scheduled ? action(rule) : null}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {children}
    </section>
  );
}

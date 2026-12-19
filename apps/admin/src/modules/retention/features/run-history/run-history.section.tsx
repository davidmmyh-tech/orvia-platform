import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow } from "@orvistra/ui/ui/table";
import { useInfiniteQuery } from "@tanstack/react-query";
import { runLabel, runResult, runTone } from "../../shared/retention-format";
import { retentionRunsQuery } from "../../shared/retention-queries";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/** The runs of every rule, newest first: counts and times only. */
export function RunHistorySection() {
  const runs = useInfiniteQuery(retentionRunsQuery);
  const items = runs.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section className="space-y-3" aria-labelledby="retention-runs-heading">
      <h2 id="retention-runs-heading" className="font-display text-xl font-semibold">
        Recent runs
      </h2>

      {runs.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(runs.error)}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={runs.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Rule</TableHead>
            <TableHead>Run</TableHead>
            <TableHead>Result</TableHead>
            <TableHead>Started by</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.isPending && <TableLoadingRows columns={5} />}
          {runs.isSuccess && items.length === 0 && <TableEmpty colSpan={5} title="No runs yet" description="The first daily run, or a dry run, appears here." />}
          {items.map((run) => (
            <TableRow key={run.id}>
              <TableCell className="whitespace-nowrap">{dateFormat.format(new Date(run.startedAt))}</TableCell>
              <TableCell dir="ltr">{run.ruleId}</TableCell>
              <TableCell>
                <Badge variant={runTone(run)}>{runLabel(run)}</Badge>
              </TableCell>
              <TableCell>{runResult(run)}</TableCell>
              <TableCell>{run.requestedById ? "Staff" : "Daily run"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {runs.hasNextPage && (
        <Button variant="outline" loading={runs.isFetchingNextPage} onClick={() => void runs.fetchNextPage()}>
          Show older runs
        </Button>
      )}
    </section>
  );
}

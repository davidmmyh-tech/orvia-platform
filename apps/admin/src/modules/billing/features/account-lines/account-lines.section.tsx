import { errorText } from "@/lib/error-text";
import { groupCreditBlocks } from "@orvistra/content";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import { accountLinesQuery } from "../../shared/billing-queries";
import { day, LINE_LABELS, money, when } from "../../shared/billing-labels";

/**
 * An account's renewing lines on its admin page (billing/renewing-lines.md), read-only and as
 * the owner sees them: the paid slots and the workspace that uses each, the extra monthly credits,
 * the next renewal line by line, and the workspaces that are locked.
 */
export function AccountLinesSection({ accountId }: { accountId: string }) {
  const lines = useQuery(accountLinesQuery(accountId));
  const data = lines.data;

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold">Workspaces, websites and credits paid for</h2>
      {lines.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {errorText(lines.error)}
            <Button variant="outline" size="sm" onClick={() => lines.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {data && (
        <p className="text-sm text-muted-foreground">
          {`The plan covers ${data.covered.workspaces === null ? "any number of workspaces" : `${data.covered.workspaces.toLocaleString("en")} workspaces`} and ${data.covered.websites.toLocaleString("en")} websites with no slot.`}
        </p>
      )}
      {!lines.isError && (
        <Table aria-busy={lines.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Slot</TableHead>
              <TableHead>Used by</TableHead>
              <TableHead>A month</TableHead>
              <TableHead>Paid until</TableHead>
              <TableHead>At renewal</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.isPending && <TableLoadingRows columns={5} />}
            {data?.slots.length === 0 && (
              <TableEmpty
                colSpan={5}
                title="No paid slots."
                description="The account uses only what its plan covers."
              />
            )}
            {data?.slots.map((slot) => (
              <TableRow key={slot.id}>
                <TableRowHeader>{LINE_LABELS[slot.feature]}</TableRowHeader>
                <TableCell>{slot.usedBy ?? "Free"}</TableCell>
                <TableCell>{money(slot.monthlyPrice, slot.currency)}</TableCell>
                <TableCell>{day(slot.paidUntil)}</TableCell>
                <TableCell>
                  <Badge variant={slot.renews ? "ok" : "off"}>
                    {slot.renews ? "Renews" : "Stops"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {data?.credits && (data.credits.now.blocks > 0 || data.credits.next > 0) && (
        <p className="text-sm">
          {`Extra monthly credits: ${data.credits.now.credits.toLocaleString("en")} now (blocks: ${data.credits.now.blocks}); blocks from the next period: ${data.credits.next}.`}
        </p>
      )}

      {data?.renewal && (
        <div className="space-y-2">
          <h3 className="font-semibold">{`Next renewal, ${day(data.renewal.renewsAt)}`}</h3>
          <ul className="space-y-1 text-sm">
            <li>{`Plan: ${money(data.renewal.planAmount, data.renewal.currency)}`}</li>
            {groupCreditBlocks(data.renewal.lines).map((line, index) => (
              <li key={index}>
                {`${line.feature ? LINE_LABELS[line.feature] : "Plan"} (${line.blocks ? `${(line.credits ?? 0).toLocaleString("en")} in ${line.blocks} ${line.blocks === 1 ? "block" : "blocks"}` : (line.workspaceName ?? "free")}): ${money(line.amount, data.renewal!.currency)}`}
              </li>
            ))}
            <li className="font-semibold">{`Total: ${money(data.renewal.total, data.renewal.currency)}`}</li>
          </ul>
          {data.renewal.workspaces.some((w) => !w.stays) && (
            <p className="text-sm text-muted-foreground">
              {`Locked at this renewal: ${data.renewal.workspaces
                .filter((w) => !w.stays)
                .map((w) => w.name)
                .join(", ")}.`}
            </p>
          )}
        </div>
      )}
      {data && !data.renewal && (
        <p className="text-sm text-muted-foreground">No renewal is coming.</p>
      )}

      {data && data.locked.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Locked workspaces</h3>
          <ul className="space-y-1 text-sm">
            {data.locked.map((w) => (
              <li key={w.id}>{`${w.name}, since ${when(w.lockedAt)}`}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { recoveryRequestsQuery } from "../../shared/customers-queries";
import { RECOVERY_STATUS_LABELS, RECOVERY_STATUS_TONE } from "../../shared/customer-labels";
import type { RecoveryRequestSummary, RecoveryStatus } from "../../shared/users.service";

type Props = {
  /** Undefined: those waiting for staff (waiting and linked). */
  status: RecoveryStatus | undefined;
  onStatus: (status: RecoveryStatus | undefined) => void;
  requestLink: (request: RecoveryRequestSummary, children: ReactNode) => ReactNode;
};

const OPEN = "open";
const STATUSES = Object.keys(RECOVERY_STATUS_LABELS) as RecoveryStatus[];
const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

/** The recovery queue, oldest first. Every staff member reads it; admins act on a request's page. */
export function RecoveryListPage({ status, onStatus, requestLink }: Props) {
  const requests = useInfiniteQuery(recoveryRequestsQuery(status));
  const items = requests.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Account recovery</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Owners who lost both their email and their password. Read the answers beside the account, link the request to it, then an admin approves or rejects it. The system never judges an answer.
        </p>
      </div>

      <div className="max-w-xs space-y-1.5">
        <Label htmlFor="recovery-status">Show</Label>
        <Select value={status ?? OPEN} onValueChange={(value) => onStatus(value === OPEN ? undefined : (value as RecoveryStatus))}>
          <SelectTrigger id="recovery-status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OPEN}>Waiting for staff</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {RECOVERY_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {requests.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(requests.error)}</AlertDescription>
        </Alert>
      )}

      {requests.isSuccess && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No requests here.</p>
      ) : (
        <Table aria-busy={requests.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Old email</TableHead>
              <TableHead>Asked</TableHead>
              <TableHead>State</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.isPending && <TableLoadingRows columns={4} />}
            {items.map((request) => (
              <TableRow key={request.id}>
                <TableRowHeader>
                  {requestLink(request, <span className="font-semibold">{request.name}</span>)}
                  <bdi dir="ltr" className="block text-sm text-muted-foreground">
                    {request.newEmail}
                  </bdi>
                </TableRowHeader>
                <TableCell>{request.oldEmail ? <bdi dir="ltr">{request.oldEmail}</bdi> : <span className="text-muted-foreground">Doesn't remember</span>}</TableCell>
                <TableCell>{dateTimeFormat.format(new Date(request.requestedAt))}</TableCell>
                <TableCell>
                  <Badge variant={RECOVERY_STATUS_TONE[request.status]}>{RECOVERY_STATUS_LABELS[request.status]}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {requests.hasNextPage && (
        <Button variant="outline" loading={requests.isFetchingNextPage} onClick={() => void requests.fetchNextPage()}>
          Show more
        </Button>
      )}
    </section>
  );
}

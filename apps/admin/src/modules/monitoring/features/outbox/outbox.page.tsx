import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow } from "@orvistra/ui/ui/table";
import { Inbox } from "lucide-react";
import { errorText } from "@/lib/error-text";
import { failureLabel, kindLabel, subjectOf } from "./outbox.schema";
import { useOutbox } from "./use-outbox";

const COLUMNS = 6;

/**
 * The outbox (outbox.md): what changes still owe outside the database, and the rows that stopped
 * being tried after ten failures, to retry or discard. UI only; see useOutbox.
 */
export function OutboxPage() {
  const { outbox, retry, retryingId, retryError, confirming, askDiscard, cancelDiscard, discard, discarding, discardError } = useOutbox();
  const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
  const numbers = outbox.data?.numbers;
  const value = (n: number | undefined) => n ?? "—";

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Work a saved change still owes outside the database, such as telling the stores app to show a store&apos;s new pages. It is sent right after the change and tried again when that fails. After ten failures it stops and waits here.
      </p>
      {outbox.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>The outbox could not be read. {errorText(outbox.error)}</span>
            <Button variant="outline" size="sm" onClick={() => void outbox.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Waiting" value={value(numbers?.waiting)} hint="Not sent yet, still being tried" />
        <StatCard label="Stopped" value={value(numbers?.failed)} hint="Failed ten times; wait for you" />
        <StatCard label="Oldest waiting" value={numbers ? (numbers.oldestWaitingAt ? dateFormat.format(new Date(numbers.oldestWaitingAt)) : "None") : "—"} />
      </div>

      <section aria-labelledby="outbox-failed-title" className="space-y-3">
        <h2 id="outbox-failed-title" className="text-lg font-semibold">
          Stopped being tried
        </h2>
        {retryError && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(retryError)}</AlertDescription>
          </Alert>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Stopped</TableHead>
              <TableHead>What</TableHead>
              <TableHead>For</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Last failure</TableHead>
              <TableHead className="text-end">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {outbox.isPending && <TableLoadingRows columns={COLUMNS} />}
            {outbox.data?.failed.length === 0 && <TableEmpty colSpan={COLUMNS} icon={<Inbox aria-hidden />} title="Nothing has stopped being tried." />}
            {outbox.data?.failed.map((message) => (
              <TableRow key={message.id}>
                <TableCell>{message.failedAt ? dateFormat.format(new Date(message.failedAt)) : ""}</TableCell>
                <TableCell>{kindLabel(message.kind)}</TableCell>
                <TableCell className="font-mono text-xs" dir="ltr">
                  {subjectOf(message)}
                </TableCell>
                <TableCell className="tabular-nums">{message.attempts}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{failureLabel(message.lastError)}</TableCell>
                <TableCell className="text-end">
                  <div className="inline-flex gap-2">
                    <Button variant="outline" size="sm" loading={retryingId === message.id} disabled={retryingId !== null && retryingId !== message.id} onClick={() => retry(message.id)}>
                      Retry
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => askDiscard(message.id)}>
                      Discard
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && cancelDiscard()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard this item?</DialogTitle>
            <DialogDescription>It is never sent. A store&apos;s pages still follow the change within minutes, on their own time limit.</DialogDescription>
          </DialogHeader>
          {discardError && (
            <Alert variant="destructive">
              <AlertDescription>{errorText(discardError)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={cancelDiscard} disabled={discarding}>
              Cancel
            </Button>
            <Button variant="destructive" loading={discarding} onClick={discard}>
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

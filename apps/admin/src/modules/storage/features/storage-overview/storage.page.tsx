import { StatCard } from "@orvistra/ui/app/stat-card";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { type ReactNode, useState } from "react";
import { errorText } from "@/lib/error-text";
import { checkResult } from "./storage-format";
import { useStorage } from "./use-storage";

const n = (value: number) => value.toLocaleString("en");
const size = (bytes: number) => formatFileSize(bytes, "en");
const when = (iso: string) => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/**
 * File storage, for staff admins (files-and-storage.md, Admin): what is stored, what waits or is
 * stuck, the last check of storage against the database, and the workspaces that take the most.
 * Counts and ids only: a file's name or picture is never shown here. UI only; see useStorage.
 */
export function StoragePage({ accountLink, settings }: { accountLink: (accountId: string) => ReactNode; /** The settings card, a feature of its own. */ settings?: ReactNode }) {
  const { page, setPage, numbers, workspaces, refresh, check, retry } = useStorage();
  const [forcing, setForcing] = useState(false);
  const data = numbers.data;
  const last = data?.lastCheck ?? null;
  const pages = workspaces.data ? Math.max(1, Math.ceil(workspaces.data.total / workspaces.data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">File storage</h1>
          <p className="max-w-prose text-sm text-muted-foreground">
            What workspaces keep: logos, photos and what the team makes. Uploads and deletes stop while the flag
            brand_assets is off; stored files are still served.
          </p>
        </div>
        <Button variant="outline" onClick={() => void refresh()}>
          Refresh
        </Button>
      </header>

      {numbers.isError && (
        <Alert variant="destructive">
          <AlertDescription>The storage numbers could not be read. Refresh to try again.</AlertDescription>
        </Alert>
      )}

      {data && (
        <>
          <section aria-labelledby="storage-stored" className="space-y-3">
            <h2 id="storage-stored" className="text-lg font-semibold">
              Stored now
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="In use, thumbnails included" value={size(data.totalBytes)} />
              <StatCard label="Files stored" value={n(data.files)} />
              <StatCard label="Workspaces with files" value={n(data.workspaces)} />
              <StatCard label="Uploads being written" value={n(data.uploading)} />
              <StatCard label="Made files not saved yet" value={n(data.unsavedFiles)} hint={`${size(data.unsavedBytes)}, not counted in use`} />
            </div>
          </section>

          {settings}

          <section aria-labelledby="storage-activity" className="space-y-3">
            <h2 id="storage-activity" className="text-lg font-semibold">
              Last {data.days} days
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Uploads stored" value={n(data.uploadsDone)} />
              <StatCard label="Uploads that failed" value={n(data.uploadsFailed)} />
              <StatCard label="Refused: storage full" value={n(data.refusedFull)} />
              <StatCard label="Blob removals that failed" value={n(data.blobDeletesFailed)} />
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-lg font-semibold">Waiting and stuck</h2>
              </CardTitle>
              <CardDescription>
                A deleted file's blob is removed within a minute. One that could not be removed after 20 tries stops
                being tried until it is put back in line.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard label="Blobs waiting to be removed" value={n(data.deletionsQueued)} />
                <StatCard label="Of those, stuck" value={n(data.deletionsStuck)} />
                <StatCard label="Failed uploads, kept 7 days" value={n(data.failedUploads)} />
                <StatCard label="Exports being prepared" value={n(data.exportsInProgress)} />
                <StatCard label="Exports that failed" value={n(data.exportsFailed)} />
              </div>
              <div className="flex flex-col items-start gap-1.5">
                <Button variant="outline" disabled={data.deletionsStuck === 0} loading={retry.isPending} onClick={() => retry.mutate()}>
                  Try stuck removals again
                </Button>
                {retry.data !== undefined && !retry.isPending && (
                  <span role="status" className="text-sm font-semibold">
                    {n(retry.data)} put back in line
                  </span>
                )}
                {retry.error != null && (
                  <span role="alert" className="text-sm font-semibold text-error">
                    {errorText(retry.error)}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2 className="text-lg font-semibold">Check of storage against the database</h2>
              </CardTitle>
              <CardDescription>
                Every night, blobs with no row are removed and files with no blob are reported. When more than 20 blobs
                and more than half of all have no row, none are removed: that is what the wrong database or an old
                backup looks like, so a person decides.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {last === null ? (
                <p className="text-sm text-muted-foreground">No check has run yet.</p>
              ) : (
                <p className="text-sm">
                  <span className="font-semibold">
                    {when(last.startedAt)}
                    {last.byStaff ? ", started by staff" : ""}:
                  </span>{" "}
                  {checkResult(last)}
                </p>
              )}
              {last?.held && (
                <Alert variant="warning">
                  <AlertTitle>The last check removed nothing</AlertTitle>
                  <AlertDescription>
                    {n(last.orphans)} of {n(last.blobs)} blobs have no row. Check that the API points at the right
                    database and storage before removing them.
                  </AlertDescription>
                </Alert>
              )}
              {last !== null && last.missing > 0 && (
                <Alert variant="warning">
                  <AlertTitle>{n(last.missing)} files have no blob</AlertTitle>
                  <AlertDescription>
                    Their rows are kept. The first {n(last.missingFileIds.length)} ids:{" "}
                    <span className="break-all font-mono text-[13px]">{last.missingFileIds.join(", ")}</span>
                  </AlertDescription>
                </Alert>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" loading={check.isPending && !check.variables} onClick={() => check.mutate(false)}>
                  Run the check now
                </Button>
                {last?.held && (
                  <Dialog open={forcing} onOpenChange={(open) => !check.isPending && setForcing(open)}>
                    <DialogTrigger asChild>
                      <Button variant="destructive">Remove them anyway</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Remove every blob with no row?</DialogTitle>
                        <DialogDescription>
                          The check runs again and removes all blobs it finds with no row, about {n(last.orphans)}. This
                          cannot be undone.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setForcing(false)}>
                          Cancel
                        </Button>
                        <Button variant="destructive" loading={check.isPending} onClick={() => check.mutate(true, { onSuccess: () => setForcing(false) })}>
                          Remove them
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
              {check.isSuccess && (
                <span role="status" className="block text-sm font-semibold">
                  The check was started. Refresh in a moment for its result.
                </span>
              )}
              {check.error != null && (
                <span role="alert" className="block text-sm font-semibold text-error">
                  {errorText(check.error)}
                </span>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <section aria-labelledby="storage-workspaces" className="space-y-3">
        <h2 id="storage-workspaces" className="text-lg font-semibold">
          By workspace
        </h2>
        {workspaces.isError && (
          <Alert variant="destructive">
            <AlertDescription>The workspaces could not be read. Refresh to try again.</AlertDescription>
          </Alert>
        )}
        <Table aria-busy={workspaces.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Workspace</TableHead>
              <TableHead>In use</TableHead>
              <TableHead>Files</TableHead>
              <TableHead>Account</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {workspaces.isPending && <TableLoadingRows columns={4} />}
            {workspaces.data?.total === 0 && <TableEmpty colSpan={4} title="No workspace keeps a file yet." />}
            {workspaces.data?.items.map((row) => (
              <TableRow key={row.workspaceId}>
                <TableRowHeader>{row.workspaceName}</TableRowHeader>
                <TableCell>{size(row.bytes)}</TableCell>
                <TableCell>{n(row.files)}</TableCell>
                <TableCell>{accountLink(row.accountId)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {pages > 1 && (
          <nav className="flex flex-wrap items-center gap-3" aria-label="Workspaces pages">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {page} of {pages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </nav>
        )}
      </section>
    </div>
  );
}

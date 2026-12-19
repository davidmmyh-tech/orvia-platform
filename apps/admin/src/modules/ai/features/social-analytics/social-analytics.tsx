import { errorText } from "@/lib/error-text";
import { Loader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { DownloadCloud, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import type { Channel } from "../../shared/social.service";
import type { HistoryState } from "../../shared/social-analytics.service";
import { useSocialAnalytics } from "./use-social-analytics";

const n = (value: number) => value.toLocaleString("en");
const time = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const CHANNEL: Record<Channel, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn" };
const HISTORY: Record<HistoryState, string> = { waiting: "Histories waiting", importing: "Histories coming in", ready: "Histories brought in", failed: "Histories failed" };

/**
 * Social analytics, for staff (social-analytics.md): where the channels' histories stand, channels
 * read late, the reads of the last two days, what is stored, and the failed histories with a way
 * to bring one in again. Never a post's text or an account's handle. UI only; see
 * useSocialAnalytics.
 */
export function SocialAnalytics({ accountLink }: { accountLink: (accountId: string) => ReactNode }) {
  const { numbers, importing, importAgain, importError } = useSocialAnalytics();
  const data = numbers.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">Social analytics</h2>
        </CardTitle>
        <CardDescription>
          The worker brings in each connected channel's last 90 days, then reads its numbers through the day and its audience once a week. It shares the flag social_publishing: off, nothing is
          read or brought in, and what is stored stays.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {numbers.isPending && <Loader label="Reading the analytics numbers" />}
        {numbers.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              The analytics numbers could not be read.
              <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {data.byHistory.map(({ state, accounts }) => (
                <StatCard key={state} label={HISTORY[state]} value={n(accounts)} />
              ))}
              <StatCard label={`Channels not read for over ${String(data.notReadHours)} hours`} value={n(data.notRead)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Reads that worked" value={n(data.readsDone)} hint="Today and yesterday (UTC)" />
              <StatCard label="Reads that failed" value={n(data.readsFailed)} hint="Today and yesterday (UTC)" />
              <StatCard label="Pictures copied" value={n(data.picturesCopied)} hint="Today and yesterday (UTC)" />
              <StatCard label="Pictures left out" value={n(data.picturesRefused)} hint="Refused, too large or not fetched; today and yesterday (UTC)" />
              <StatCard label="Channel posts stored" value={n(data.posts)} />
              <StatCard label="Daily rows stored" value={n(data.dailyRows)} hint="Channels' days and posts' days" />
              <StatCard label="Pictures stored" value={n(data.pictures)} />
              <StatCard label="Size of the pictures" value={formatFileSize(data.pictureBytes, "en")} hint="Counted against no workspace's storage" />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Histories that failed</h3>
                <Button variant="outline" size="sm" loading={numbers.isFetching} onClick={() => void numbers.refetch()}>
                  <RefreshCw aria-hidden />
                  Refresh
                </Button>
              </div>
              <p className="text-[13px] text-muted-foreground">A history is tried three times, an hour apart. A channel whose history failed is still read from then on; only its past is missing.</p>
              {importError != null && (
                <Alert variant="destructive">
                  <AlertDescription>{errorText(importError)}</AlertDescription>
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Workspace</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Tries</TableHead>
                    <TableHead>Last try ended</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.failed.length === 0 && <TableEmpty colSpan={5} title="No history failed." />}
                  {data.failed.map((history) => (
                    <TableRow key={history.socialAccountId}>
                      <TableRowHeader>
                        <span className="block">{history.workspaceName}</span>
                        {accountLink(history.accountId)}
                      </TableRowHeader>
                      <TableCell>{CHANNEL[history.channel]}</TableCell>
                      <TableCell>{n(history.attempts)}</TableCell>
                      <TableCell>{history.endedAt ? time.format(new Date(history.endedAt)) : "Unknown"}</TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            loading={importing === history.socialAccountId}
                            disabled={importing !== null && importing !== history.socialAccountId}
                            aria-label={`Import again: ${CHANNEL[history.channel]} history of ${history.workspaceName}`}
                            onClick={() => importAgain(history.socialAccountId)}
                          >
                            <DownloadCloud aria-hidden />
                            Import again
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

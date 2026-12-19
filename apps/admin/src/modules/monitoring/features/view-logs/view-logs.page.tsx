import { errorText } from "@/lib/error-text";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Switch } from "@orvistra/ui/ui/switch";
import {
  Table,
  TableAction,
  TableBody,
  TableCard,
  TableCards,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
} from "@orvistra/ui/ui/table";
import { ChevronDown, ChevronUp, RefreshCw, ScrollText } from "lucide-react";
import { memo, useId, useSyncExternalStore } from "react";
import type { LogEntry } from "../../shared/monitoring.service";
import { formatDateTime, formatNumber } from "../../shared/monitoring-format";
import { useViewLogs } from "./use-view-logs";
import { detailsOf, isLogLevel, LEVEL_BADGE, LEVEL_OPTIONS, MAX_LINES } from "./view-logs.schema";

/** The width where the table replaces the cards (Tailwind's sm), as TableCards and cardsBelowSm use it. */
const WIDE_QUERY = "(min-width: 640px)";

/** Wide screens get the table, narrow ones the cards: only one is rendered, never both hidden by CSS. */
function useIsWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => typeof window.matchMedia !== "function" || window.matchMedia(WIDE_QUERY).matches,
  );
}

const detailsIdOf = (id: string, view: "row" | "card") => `log-${view}-${id}`;

type LineProps = { entry: LogEntry; open: boolean; onToggle: (id: string) => void };

function DetailsButton({ entry, open, onToggle, controls }: LineProps & { controls: string }) {
  const locale = "en";
  const time = formatDateTime(entry.time, locale);
  return (
    <TableAction
      label={open ? `Hide details of the line from ${time}` : `Show details of the line from ${time}`}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      onClick={() => onToggle(entry.id)}
    >
      {open ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
    </TableAction>
  );
}

function Message({ entry, withRequestId = false }: { entry: LogEntry; withRequestId?: boolean }) {
  return (
    <div dir="ltr" className="space-y-0.5 text-start">
      <div className="break-words">{entry.message}</div>
      {entry.event && <div className="font-mono text-xs text-muted-foreground">{entry.event}</div>}
      {withRequestId && entry.requestId && (
        <div className="truncate font-mono text-xs text-muted-foreground">{entry.requestId}</div>
      )}
    </div>
  );
}

/** One line as a table row. Memoized: loading an older page does not render the lines above it again. */
const LogRow = memo(function LogRow({ entry, open, onToggle }: LineProps) {
  const locale = "en";
  const details = detailsOf(entry);
  const badge = LEVEL_BADGE[entry.level];
  const detailsId = detailsIdOf(entry.id, "row");
  return (
    <>
      <TableRow>
        <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
          {formatDateTime(entry.time, locale)}
        </TableCell>
        <TableCell>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </TableCell>
        <TableCell>
          <Message entry={entry} />
        </TableCell>
        <TableCell dir="ltr" className="text-start font-mono text-xs text-muted-foreground">
          {entry.requestId ? (
            <span className="block max-w-36 truncate" title={entry.requestId}>
              {entry.requestId}
            </span>
          ) : (
            "—"
          )}
        </TableCell>
        <TableCell className="text-end">
          {details && (
            <DetailsButton entry={entry} open={open} onToggle={onToggle} controls={detailsId} />
          )}
        </TableCell>
      </TableRow>
      {open && details && (
        <TableRow id={detailsId}>
          <TableCell colSpan={5} className="bg-subtle">
            <pre
              dir="ltr"
              className="overflow-x-auto text-start font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
            >
              {details}
            </pre>
          </TableCell>
        </TableRow>
      )}
    </>
  );
});

/** The same line as a card, below 640px. */
const LogCard = memo(function LogCard({ entry, open, onToggle }: LineProps) {
  const locale = "en";
  const details = detailsOf(entry);
  const badge = LEVEL_BADGE[entry.level];
  const detailsId = detailsIdOf(entry.id, "card");
  return (
    <TableCard>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={badge.variant}>{badge.label}</Badge>
          <span className="text-[13px] tabular-nums text-muted-foreground">
            {formatDateTime(entry.time, locale)}
          </span>
        </div>
        {details && (
          <DetailsButton entry={entry} open={open} onToggle={onToggle} controls={detailsId} />
        )}
      </div>
      <Message entry={entry} withRequestId />
      {open && details && (
        <pre
          id={detailsId}
          dir="ltr"
          className="overflow-x-auto rounded-lg bg-subtle p-3 text-start font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
        >
          {details}
        </pre>
      )}
    </TableCard>
  );
});

/** The API's recent log lines, newest first: level, search, live updates, older pages on scroll. */
export function ViewLogsPage() {
  const locale = "en";
  const { endRef, ...logs } = useViewLogs();
  const wide = useIsWide();
  const levelId = useId();
  const searchId = useId();
  const liveId = useId();
  const emptyKey = logs.searchedFor ? "No line matches your search." : "No log lines at this level yet.";
  const showEmpty = !logs.isPending && logs.entries.length === 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">The last 500 lines this API process wrote, newest first, with secrets removed. A restart clears them; the server keeps the full log.</p>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={levelId}>Show</Label>
          <Select
            value={logs.level}
            onValueChange={(value) => isLogLevel(value) && logs.setLevel(value)}
          >
            <SelectTrigger id={levelId} className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVEL_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor={searchId}>Search logs</Label>
          <Input
            id={searchId}
            type="search"
            maxLength={200}
            value={logs.search}
            placeholder="Message, event or request id"
            onChange={(event) => logs.setSearch(event.target.value)}
          />
        </div>
        <div className="flex min-h-11 items-center gap-2">
          <Switch id={liveId} checked={logs.live} onCheckedChange={logs.setLive} />
          <Label htmlFor={liveId}>Live</Label>
        </div>
        {!logs.live && (
          <Button variant="outline" onClick={logs.refresh} loading={logs.refreshing} spinIcon>
            <RefreshCw aria-hidden />
            Refresh
          </Button>
        )}
      </div>

      {logs.error && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(logs.error)}</AlertDescription>
        </Alert>
      )}

      {!logs.isPending && logs.entries.length > 0 && (
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          {`Lines shown: ${formatNumber(logs.entries.length, locale, 0)}, newest first`}
        </p>
      )}

      {wide ? (
        <Table
          density="compact"
          aria-busy={logs.isPending || logs.isRefreshing || undefined}
          className={logs.isRefreshing ? "opacity-60" : undefined}
        >
          <TableHeader>
            <TableRow>
              <TableHead className="w-44">Time</TableHead>
              <TableHead className="w-28">Level</TableHead>
              <TableHead>Message</TableHead>
              <TableHead className="w-40">Request id</TableHead>
              <TableHead className="w-16 text-end">
                <span className="sr-only">Details</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.isPending && <TableLoadingRows columns={5} rows={8} />}
            {showEmpty && (
              <TableEmpty colSpan={5} icon={<ScrollText aria-hidden />} title={emptyKey} />
            )}
            {logs.entries.map((entry) => (
              <LogRow
                key={entry.id}
                entry={entry}
                open={logs.openIds.has(entry.id)}
                onToggle={logs.toggle}
              />
            ))}
          </TableBody>
        </Table>
      ) : (
        <TableCards className={logs.isRefreshing ? "opacity-60" : undefined}>
          {logs.isPending && (
            <li>
              <Loader className="py-6" />
            </li>
          )}
          {showEmpty && (
            <li className="py-6 text-center text-sm text-muted-foreground">{emptyKey}</li>
          )}
          {logs.entries.map((entry) => (
            <LogCard
              key={entry.id}
              entry={entry}
              open={logs.openIds.has(entry.id)}
              onToggle={logs.toggle}
            />
          ))}
        </TableCards>
      )}

      {/* The end of the list: watched to load older lines before you reach it; the button does the same by keyboard. */}
      {logs.entries.length > 0 && (
        <div ref={endRef} className="flex justify-center py-2">
          {logs.hasOlder ? (
            <Button variant="outline" onClick={logs.loadOlder} loading={logs.isLoadingOlder}>
              {(logs.isLoadingOlder ? "Loading older lines…" : "Load older lines")}
            </Button>
          ) : (
            <p className="text-center text-[13px] text-muted-foreground">
              {logs.atLimit ? `Showing the newest ${formatNumber(MAX_LINES, locale, 0)} lines. Pick a level or search to reach older ones.` : "No older lines. The API keeps its last 500."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

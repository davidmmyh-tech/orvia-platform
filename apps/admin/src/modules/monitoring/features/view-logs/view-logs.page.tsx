import { Loader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Input } from "@orvia/ui/ui/input";
import { Label } from "@orvia/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvia/ui/ui/select";
import { Switch } from "@orvia/ui/ui/switch";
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
} from "@orvia/ui/ui/table";
import { ChevronDown, ChevronUp, RefreshCw, ScrollText } from "lucide-react";
import { memo, useId, useSyncExternalStore } from "react";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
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
  const { t, locale } = useT();
  const time = formatDateTime(entry.time, locale);
  return (
    <TableAction
      label={t(open ? "monitoring.logs.hideDetails" : "monitoring.logs.details", { time })}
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
  const { t, locale } = useT();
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
          <Badge variant={badge.variant}>{t(badge.label)}</Badge>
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
  const { t, locale } = useT();
  const details = detailsOf(entry);
  const badge = LEVEL_BADGE[entry.level];
  const detailsId = detailsIdOf(entry.id, "card");
  return (
    <TableCard>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={badge.variant}>{t(badge.label)}</Badge>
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
  const { t, locale } = useT();
  const { endRef, ...logs } = useViewLogs();
  const wide = useIsWide();
  const levelId = useId();
  const searchId = useId();
  const liveId = useId();
  const emptyKey = logs.searchedFor ? "monitoring.logs.noMatch" : "monitoring.logs.empty";
  const showEmpty = !logs.isPending && logs.entries.length === 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("monitoring.logs.description")}</p>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={levelId}>{t("monitoring.logs.level")}</Label>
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
                  {t(option.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor={searchId}>{t("monitoring.logs.search")}</Label>
          <Input
            id={searchId}
            type="search"
            maxLength={200}
            value={logs.search}
            placeholder={t("monitoring.logs.searchPlaceholder")}
            onChange={(event) => logs.setSearch(event.target.value)}
          />
        </div>
        <div className="flex min-h-11 items-center gap-2">
          <Switch id={liveId} checked={logs.live} onCheckedChange={logs.setLive} />
          <Label htmlFor={liveId}>{t("monitoring.logs.live")}</Label>
        </div>
        {!logs.live && (
          <Button variant="outline" onClick={logs.refresh} loading={logs.refreshing}>
            <RefreshCw aria-hidden />
            {t("monitoring.logs.refresh")}
          </Button>
        )}
      </div>

      {logs.error && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(logs.error))}</AlertDescription>
        </Alert>
      )}

      {!logs.isPending && logs.entries.length > 0 && (
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          {t("monitoring.logs.shown", { count: formatNumber(logs.entries.length, locale, 0) })}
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
              <TableHead className="w-44">{t("monitoring.logs.column.time")}</TableHead>
              <TableHead className="w-28">{t("monitoring.logs.column.level")}</TableHead>
              <TableHead>{t("monitoring.logs.column.message")}</TableHead>
              <TableHead className="w-40">{t("monitoring.logs.column.request")}</TableHead>
              <TableHead className="w-16 text-end">
                <span className="sr-only">{t("monitoring.logs.column.details")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.isPending && <TableLoadingRows columns={5} rows={8} />}
            {showEmpty && (
              <TableEmpty colSpan={5} icon={<ScrollText aria-hidden />} title={t(emptyKey)} />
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
            <li className="py-6 text-center text-sm text-muted-foreground">{t(emptyKey)}</li>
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
              {t(
                logs.isLoadingOlder ? "monitoring.logs.loadingOlder" : "monitoring.logs.loadOlder",
              )}
            </Button>
          ) : (
            <p className="text-center text-[13px] text-muted-foreground">
              {t(logs.atLimit ? "monitoring.logs.limit" : "monitoring.logs.end", {
                count: formatNumber(MAX_LINES, locale, 0),
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

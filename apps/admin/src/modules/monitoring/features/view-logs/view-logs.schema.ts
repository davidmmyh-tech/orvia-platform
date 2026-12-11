import type { MessageKey } from "@/lib/i18n";
import type { LogEntry, LogLevel } from "../../shared/monitoring.service";

/** Pure rules of the logs view. */

/** How the view opens: info and above, no search, not live (you turn live on when you watch). */
export const LOG_DEFAULTS = { level: "info", search: "", live: false } as const satisfies {
  level: LogLevel;
  search: string;
  live: boolean;
};

/** Lines per page: one screen and a bit, so each page renders at once. */
export const PAGE_SIZE = 25;

/**
 * The list stops growing here (8 pages): past it, rendering slows while the lines are rarely read.
 * Older lines are one level or search away.
 */
export const MAX_LINES = 200;

/** Wait this long after the last key before searching, so typing does not send a request per key. */
export const SEARCH_DELAY_MS = 300;

/** Load the next page this far before the end of the list comes into view. */
export const LOAD_AHEAD_PX = 400;

/** The levels you can show, from the lowest. Trace is never written outside debugging. */
export const LEVEL_OPTIONS = [
  { value: "debug", label: "monitoring.logs.level.debug" },
  { value: "info", label: "monitoring.logs.level.info" },
  { value: "warn", label: "monitoring.logs.level.warn" },
  { value: "error", label: "monitoring.logs.level.error" },
] as const satisfies readonly { value: LogLevel; label: MessageKey }[];

export const LEVEL_BADGE = {
  trace: { variant: "off", label: "monitoring.logs.levelName.trace" },
  debug: { variant: "off", label: "monitoring.logs.levelName.debug" },
  info: { variant: "info", label: "monitoring.logs.levelName.info" },
  warn: { variant: "warn", label: "monitoring.logs.levelName.warn" },
  error: { variant: "bad", label: "monitoring.logs.levelName.error" },
  fatal: { variant: "bad", label: "monitoring.logs.levelName.fatal" },
} as const satisfies Record<LogLevel, { variant: string; label: MessageKey }>;

export function isLogLevel(value: string): value is (typeof LEVEL_OPTIONS)[number]["value"] {
  return LEVEL_OPTIONS.some((option) => option.value === value);
}

/**
 * The loaded pages as one list. A line can appear twice when live updates move it from one
 * page into the next between two requests; the first one wins.
 */
export function mergePages(pages: { items: LogEntry[] }[]): LogEntry[] {
  const seen = new Set<string>();
  const lines: LogEntry[] = [];
  for (const page of pages) {
    for (const entry of page.items) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      lines.push(entry);
    }
  }
  return lines;
}

/** The fields worth showing when a line is opened, or null when it has none. */
export function detailsOf(entry: LogEntry): string | null {
  return Object.keys(entry.fields).length === 0 ? null : JSON.stringify(entry.fields, null, 2);
}

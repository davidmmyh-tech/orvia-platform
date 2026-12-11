import { Writable } from "node:stream";

/**
 * The last log lines this process wrote, for the admin's logs view (docs/features/server-monitoring.md).
 *
 * It keeps pino's output lines as written: redaction happens while pino serializes, so the
 * written line is the only form guaranteed free of secrets (a pino hook or formatter would see
 * them in clear). Writing costs a split and a slot in a ring; lines are parsed only when read.
 * In memory only: a restart clears it, and stdout keeps the full history for the log shipper.
 */

export const LOG_LEVELS = ["trace", "debug", "info", "warn", "error", "fatal"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogEntry = {
  /** Running number of the line in this process: newer lines have higher ids. The cursor for older pages. */
  id: string;
  time: string;
  level: LogLevel;
  message: string;
  /** The event name the call sent (backend-logging rule 7), when it had one. */
  event: string | null;
  requestId: string | null;
  /** The other fields of the line, already redacted and serialized by pino. */
  fields: Record<string, unknown>;
};

/** A line longer than this keeps its level, time, message, event and request id, not its fields. */
export const MAX_LINE_CHARS = 16_384;

const LEVEL_OF: Record<number, LogLevel> = { 10: "trace", 20: "debug", 30: "info", 40: "warn", 50: "error", 60: "fatal" };
const LEVEL_RANK: Record<LogLevel, number> = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60 };
const PINO_KEYS = new Set(["level", "time", "msg", "pid", "hostname", "v"]);

function parseLine(line: string): Record<string, unknown> | null {
  try {
    const raw: unknown = JSON.parse(line);
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  } catch {
    return null; // not a pino line
  }
}

/** An oversized line, cut down to what the list shows. Rare, so parsing it here is fine. */
function shorten(line: string): string | null {
  const raw = parseLine(line);
  if (!raw) return null;
  const req = raw.req as { id?: unknown } | undefined;
  return JSON.stringify({
    level: raw.level,
    time: raw.time,
    msg: typeof raw.msg === "string" ? raw.msg.slice(0, 1_000) : "",
    event: raw.event,
    req: typeof req?.id === "string" ? { id: req.id } : undefined,
    truncated: true,
  });
}

function toEntry(id: number, raw: Record<string, unknown>): LogEntry {
  const fields = Object.fromEntries(Object.entries(raw).filter(([key]) => !PINO_KEYS.has(key)));
  const req = fields.req as { id?: unknown } | undefined;
  return {
    id: String(id),
    time: new Date(Number(raw.time) || 0).toISOString(),
    level: LEVEL_OF[Number(raw.level)] ?? "info",
    message: typeof raw.msg === "string" ? raw.msg : "",
    event: typeof fields.event === "string" ? fields.event : null,
    requestId: typeof req?.id === "string" ? req.id : typeof fields.requestId === "string" ? fields.requestId : null,
    fields,
  };
}

export type LogQuery = { minLevel?: LogLevel; search?: string; before?: number; limit?: number };
export type LogPage = { items: LogEntry[]; nextCursor: string | null };

function matches(entry: LogEntry, words: string[]): boolean {
  if (words.length === 0) return true;
  const text = `${entry.message} ${entry.event ?? ""} ${entry.requestId ?? ""}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

/** Writable stream of pino's JSON lines. Keeps the newest `capacity` lines in a ring. */
export class RecentLogBuffer extends Writable {
  private readonly lines: (string | undefined)[];
  /** Where the next line goes. */
  private next = 0;
  private size = 0;
  /** Lines kept since the start: the newest line's id. */
  private written = 0;
  private partial = "";

  constructor(private readonly capacity: number) {
    super();
    this.lines = new Array<string | undefined>(capacity);
  }

  override _write(chunk: Buffer | string, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    const text = this.partial + chunk.toString();
    let start = 0;
    for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n", start)) {
      this.add(text.slice(start, end));
      start = end + 1;
    }
    this.partial = text.slice(start);
    // A line that never ends is not pino's: drop it rather than grow without bound.
    if (this.partial.length > MAX_LINE_CHARS * 4) this.partial = "";
    callback();
  }

  private add(line: string): void {
    // Pino writes one JSON object per line; anything else is not worth a slot.
    if (line.charCodeAt(0) !== 123 /* { */) return;
    const kept = line.length > MAX_LINE_CHARS ? shorten(line) : line;
    if (kept === null) return;
    this.lines[this.next] = kept;
    this.next = (this.next + 1) % this.capacity;
    if (this.size < this.capacity) this.size += 1;
    this.written += 1;
  }

  /**
   * One page, newest first: lines at or above `minLevel`, older than the `before` id when given, whose
   * message, event or request id contains every word of `search` (case ignored). `nextCursor` is the
   * id to pass as `before` for the next page, or null when no older line matches.
   */
  page({ minLevel = "info", search = "", before, limit = 50 }: LogQuery = {}): LogPage {
    const floor = LEVEL_RANK[minLevel];
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const items: LogEntry[] = [];
    // Lines are numbered in order, so the cursor says where to start: no scan of newer lines.
    const first = before === undefined ? 0 : Math.max(0, this.written - before + 1);
    for (let i = first; i < this.size; i += 1) {
      const id = this.written - i;
      const raw = parseLine(this.lines[(this.next - 1 - i + this.capacity) % this.capacity]!);
      if (!raw) continue;
      const entry = toEntry(id, raw);
      if (LEVEL_RANK[entry.level] < floor || !matches(entry, words)) continue;
      // One past the page says whether an older page exists.
      if (items.length === limit) return { items, nextCursor: items[items.length - 1]!.id };
      items.push(entry);
    }
    return { items, nextCursor: null };
  }
}

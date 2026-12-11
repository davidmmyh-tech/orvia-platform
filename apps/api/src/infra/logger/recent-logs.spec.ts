import pino from "pino";
import { redaction } from "./logger.module";
import { MAX_LINE_CHARS, RecentLogBuffer } from "./recent-logs";

const flush = () => new Promise((resolve) => setImmediate(resolve));
const line = (n: number, extra: object = {}) => JSON.stringify({ level: 30, time: n, msg: `line ${n}`, ...extra }) + "\n";
const messages = (page: { items: { message: string }[] }) => page.items.map((entry) => entry.message);

describe("RecentLogBuffer", () => {
  it("keeps the newest lines, newest first, from the given level up", async () => {
    const buffer = new RecentLogBuffer(3);
    const logger = pino({ level: "debug" }, buffer);
    logger.debug("one");
    logger.info({ event: "test.two" }, "two");
    logger.warn({ req: { id: "req-1" } }, "three");
    logger.error("four");
    await flush();

    expect(messages(buffer.page({ minLevel: "debug" }))).toEqual(["four", "three", "two"]);
    expect(buffer.page({ minLevel: "warn" }).items.map((entry) => entry.level)).toEqual(["error", "warn"]);
    const [, three, two] = buffer.page({ minLevel: "debug" }).items;
    expect(three).toMatchObject({ requestId: "req-1", event: null });
    expect(two).toMatchObject({ event: "test.two", fields: { event: "test.two" } });
  });

  it("keeps what pino redacted redacted", async () => {
    const buffer = new RecentLogBuffer(10);
    pino({ redact: redaction }, buffer).info({ user: { password: "hunter2" } }, "login");
    await flush();
    expect(JSON.stringify(buffer.page())).not.toContain("hunter2");
  });

  it("joins a line split across writes and skips what is not JSON", () => {
    const buffer = new RecentLogBuffer(10);
    buffer.write('{"level":30,"time":0,"msg":"spl');
    buffer.write('it"}\nnot json\n{not json either}\n');
    expect(messages(buffer.page())).toEqual(["split"]);
  });
});

describe("RecentLogBuffer pages", () => {
  function filled(count: number, capacity = 500) {
    const buffer = new RecentLogBuffer(capacity);
    for (let n = 1; n <= count; n += 1) buffer.write(line(n, n % 3 === 0 ? { level: 40, event: "test.warn" } : {}));
    return buffer;
  }

  it("walks back page by page with the cursor, without gaps or repeats, and ends with null", () => {
    const buffer = filled(12);
    const first = buffer.page({ minLevel: "debug", limit: 5 });
    expect(messages(first)).toEqual(["line 12", "line 11", "line 10", "line 9", "line 8"]);
    expect(first.nextCursor).toBe(first.items[4]!.id);

    const second = buffer.page({ minLevel: "debug", limit: 5, before: Number(first.nextCursor) });
    expect(messages(second)).toEqual(["line 7", "line 6", "line 5", "line 4", "line 3"]);
    const third = buffer.page({ minLevel: "debug", limit: 5, before: Number(second.nextCursor) });
    expect(messages(third)).toEqual(["line 2", "line 1"]);
    expect(third.nextCursor).toBeNull();
  });

  it("says there is no older page when the page ends exactly on the oldest line", () => {
    expect(filled(5).page({ minLevel: "debug", limit: 5 }).nextCursor).toBeNull();
  });

  it("keeps a cursor valid while newer lines arrive", () => {
    const buffer = filled(10);
    const first = buffer.page({ minLevel: "debug", limit: 4 });
    buffer.write(line(11));
    buffer.write(line(12));
    expect(messages(buffer.page({ minLevel: "debug", limit: 4, before: Number(first.nextCursor) }))).toEqual(["line 6", "line 5", "line 4", "line 3"]);
  });

  it("pages within the level and the search", () => {
    const buffer = filled(30);
    const warnings = buffer.page({ minLevel: "warn", limit: 4 });
    expect(messages(warnings)).toEqual(["line 30", "line 27", "line 24", "line 21"]);
    expect(messages(buffer.page({ minLevel: "warn", limit: 4, before: Number(warnings.nextCursor) }))).toEqual(["line 18", "line 15", "line 12", "line 9"]);
    expect(messages(buffer.page({ search: "LINE 2" }))).toEqual(["line 29", "line 28", "line 27", "line 26", "line 25", "line 24", "line 23", "line 22", "line 21", "line 20", "line 12", "line 2"]); // every word, anywhere: "line 12" has a "2"
    expect(messages(buffer.page({ search: "test.warn 1" }))).toEqual(["line 21", "line 18", "line 15", "line 12"]);
  });

  it("returns an empty last page for a cursor older than everything kept", () => {
    const buffer = filled(20, 5);
    expect(buffer.page({ minLevel: "debug", before: 3 })).toEqual({ items: [], nextCursor: null });
    expect(messages(buffer.page({ minLevel: "debug" }))).toEqual(["line 20", "line 19", "line 18", "line 17", "line 16"]);
  });
});

describe("RecentLogBuffer ring and limits", () => {
  it("keeps the newest lines in order after wrapping around many times", () => {
    const buffer = new RecentLogBuffer(3);
    for (let n = 1; n <= 10; n += 1) buffer.write(line(n));
    expect(messages(buffer.page())).toEqual(["line 10", "line 9", "line 8"]);
    expect(buffer.page().items.map((entry) => entry.id)).toEqual(["10", "9", "8"]);
  });

  it("cuts an oversized line down to what the list shows", () => {
    const buffer = new RecentLogBuffer(5);
    buffer.write(line(1, { event: "test.big", req: { id: "req-1" }, blob: "x".repeat(MAX_LINE_CHARS) }));
    const [entry] = buffer.page().items;
    expect(entry).toMatchObject({ message: "line 1", event: "test.big", requestId: "req-1", fields: { truncated: true } });
    expect(JSON.stringify(entry)).not.toContain("xxxx");
  });

  it("drops a line that never ends instead of growing", () => {
    const buffer = new RecentLogBuffer(5);
    buffer.write("{" + "x".repeat(MAX_LINE_CHARS * 5));
    buffer.write(line(2));
    // The fragment was dropped, so the next complete line stands on its own.
    expect(messages(buffer.page())).toEqual(["line 2"]);
  });
});

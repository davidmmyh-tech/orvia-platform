import { describe, expect, it } from "vitest";
import { detailsOf, LOG_DEFAULTS, mergePages } from "./view-logs.schema";

const line = (id: string, fields: Record<string, unknown> = {}) => ({
  id,
  time: "2026-12-11T09:00:00.000Z",
  level: "info" as const,
  message: `line ${id}`,
  event: null,
  requestId: null,
  fields,
});

describe("LOG_DEFAULTS", () => {
  it("opens on info and above, with no search, not live", () => {
    expect(LOG_DEFAULTS).toEqual({ level: "info", search: "", live: false });
  });
});

describe("mergePages", () => {
  it("joins the pages in order and keeps one copy of a line seen twice", () => {
    expect(mergePages([{ items: [line("9"), line("8")] }, { items: [line("8"), line("7")] }]).map((l) => l.id)).toEqual(["9", "8", "7"]);
  });
});

describe("detailsOf", () => {
  it("is null without fields, and the fields as indented JSON otherwise", () => {
    expect(detailsOf(line("1"))).toBeNull();
    expect(detailsOf(line("1", { reason: "wrong_password" }))).toBe('{\n  "reason": "wrong_password"\n}');
  });
});

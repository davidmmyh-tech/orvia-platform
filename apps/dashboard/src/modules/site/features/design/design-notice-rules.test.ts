import { describe, expect, it } from "vitest";
import type { DesignRequest, DesignRequestStatus } from "../../shared/designs.service";
import { designNotices, isDesignOpen, seenDesigns } from "./design-notice-rules";

const request = (status: DesignRequestStatus, id = "r1") => ({ id, status, endedAt: null }) as DesignRequest;
const kind = (before: DesignRequestStatus, now: DesignRequestStatus) => designNotices(seenDesigns([request(before)]), [request(now)]).map((notice) => notice.kind);

describe("notices about a custom design request", () => {
  it("says nothing the first time, when nothing moved, or about a request just sent", () => {
    expect(designNotices(null, [request("ready")])).toEqual([]);
    expect(kind("in_progress", "in_progress")).toEqual([]);
    expect(designNotices(seenDesigns([]), [request("submitted")])).toEqual([]);
  });

  it("tells what our designers did: a price, a start with a free design, ready, declined", () => {
    expect(kind("in_review", "awaiting_payment")).toEqual(["price"]);
    expect(kind("submitted", "in_progress")).toEqual(["started"]);
    expect(kind("in_progress", "ready")).toEqual(["ready"]);
    expect(kind("changes_requested", "ready")).toEqual(["ready"]);
    expect(kind("in_review", "declined")).toEqual(["declined"]);
  });

  it("leaves out what the person did, and a step that asks nothing of them", () => {
    expect(kind("awaiting_payment", "in_progress")).toEqual([]);
    expect(kind("submitted", "in_review")).toEqual([]);
    expect(kind("ready", "changes_requested")).toEqual([]);
    expect(kind("ready", "delivered")).toEqual([]);
    expect(kind("awaiting_payment", "cancelled")).toEqual([]);
  });

  it("a request is open until it ends", () => {
    expect(isDesignOpen({ endedAt: null })).toBe(true);
    expect(isDesignOpen({ endedAt: "2027-01-10T10:00:00.000Z" })).toBe(false);
  });
});

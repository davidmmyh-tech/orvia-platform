import { describe, expect, it } from "vitest";
import { lines, renewal } from "../../shared/billing.fixtures";
import type { Lines } from "../../shared/billing.service";
import { applyTick, freeSlotsBody, hasLines } from "./lines.rules";

const count = (free: number, freeRenewing: number) => ({
  now: free,
  free,
  renewing: freeRenewing,
  freeRenewing,
});
const withRenewal = (extra: object = {}) => lines(true, { renewal: renewal(extra) }) as Lines;

describe("lines rules", () => {
  it("changes one tick and leaves the other workspaces alone", () => {
    const before = withRenewal();
    const after = applyTick(before, { workspaceId: "w2", keep: false, keepWebsite: true });
    expect(after.renewal!.workspaces.map((w) => w.keep)).toEqual([true, false]);
    expect(before.renewal!.workspaces[1]!.keep).toBe(true);
    expect(
      applyTick(lines() as Lines, { workspaceId: "w2", keep: false, keepWebsite: true }).renewal,
    ).toBeNull();
  });

  it("keeps or stops the free slots of one kind and leaves the other kind as it is", () => {
    const data = withRenewal({ slots: { workspaces: count(2, 2), websites: count(1, 1) } });
    expect(freeSlotsBody(data, "workspaces", false)).toEqual({
      workspaces: [],
      freeSlots: { workspaces: 0, websites: 1 },
    });
    expect(freeSlotsBody(data, "websites", true).freeSlots).toEqual({ workspaces: 2, websites: 1 });
  });

  it("has nothing to show for an account with no plan and nothing bought", () => {
    const none = (lines(false) as Lines).offers.map((o) => ({
      ...o,
      unavailable: "no_subscription" as const,
    }));
    expect(hasLines(lines(false, { offers: none }) as Lines)).toBe(false);
    expect(hasLines(lines() as Lines)).toBe(true);
  });
});

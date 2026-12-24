import { afterEach, describe, expect, it } from "vitest";
import { queryClient } from "@/lib/api";
import { refreshBilling } from "./billing-queries";

const seed = (key: readonly unknown[]) => queryClient.setQueryData(key, { seeded: true });
const stale = (key: readonly unknown[]) => queryClient.getQueryState(key)?.isInvalidated;

afterEach(() => queryClient.clear());

describe("refreshBilling", () => {
  it("marks billing, `me` and every other module's reads stale: the plan changes what they answer", async () => {
    const keys = [["me"], ["accounts", "a1", "subscription"], ["accounts", "a1", "lines"], ["workspaces", "w1", "store"], ["channels", "w1"]];
    keys.forEach(seed);
    await refreshBilling("a1");
    for (const key of keys) expect(stale(key)).toBe(true);
  });
});

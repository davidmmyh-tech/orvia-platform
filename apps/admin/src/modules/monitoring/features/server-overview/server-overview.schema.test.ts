import { describe, expect, it } from "vitest";
import { overallState } from "./server-overview.schema";

const rule = (id: "cpu" | "heap" | "disk", state: "ok" | "pending" | "firing") => ({
  id,
  state,
  value: 1,
  since: null,
});

describe("overallState", () => {
  it("is ok when every rule is ok", () => {
    expect(overallState([rule("cpu", "ok"), rule("heap", "ok")])).toEqual({
      state: "ok",
      count: 0,
    });
  });

  it("reports the worst state and how many rules are in it", () => {
    expect(
      overallState([rule("cpu", "pending"), rule("heap", "pending"), rule("disk", "ok")]),
    ).toEqual({ state: "pending", count: 2 });
    expect(overallState([rule("cpu", "pending"), rule("heap", "firing")])).toEqual({
      state: "firing",
      count: 1,
    });
  });
});

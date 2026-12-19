import { describe, expect, it } from "vitest";
import { reasonSchema } from "./moderate-store.schema";

describe("reasonSchema", () => {
  it("takes a reason of 3 to 500 characters, trimmed", () => {
    expect(reasonSchema.parse({ reason: "  Sells what it may not  " })).toEqual({ reason: "Sells what it may not" });
    expect(reasonSchema.safeParse({ reason: " x " }).success).toBe(false);
    expect(reasonSchema.safeParse({ reason: "x".repeat(501) }).success).toBe(false);
    expect(reasonSchema.safeParse({ reason: "x".repeat(500) }).success).toBe(true);
  });
});

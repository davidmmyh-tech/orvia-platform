import { describe, expect, it } from "vitest";
import { exportFileName, findShopperSchema } from "./shopper-request.schema";

describe("finding a shopper", () => {
  it("takes an email, trimmed", () => {
    expect(findShopperSchema.parse({ email: " shopper-1@example.test " })).toEqual({ email: "shopper-1@example.test" });
    expect(findShopperSchema.safeParse({ email: "" }).success).toBe(false);
    expect(findShopperSchema.safeParse({ email: "not an email" }).success).toBe(false);
  });

  it("names the file by store and email", () => {
    expect(exportFileName("test-store-1", "shopper-1@example.test")).toBe("test-store-1-shopper-1-example-test.json");
  });
});

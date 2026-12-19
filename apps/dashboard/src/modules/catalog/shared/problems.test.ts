import { ApiError } from "@orvistra/api-client";
import { describe, expect, it } from "vitest";
import { problemKey } from "./problems";

const refused = (...details: Array<{ field: string; rule: string }>) => new ApiError(400, "validation_failed", "r1", details);

describe("why the API refused a catalog change", () => {
  it("has a text of its own for what a person can act on", () => {
    expect(problemKey(refused({ field: "options", rule: "in_stock" }))).toBe("catalog.problem.options.in_stock");
    expect(problemKey(refused({ field: "options.1.values", rule: "too_many" }))).toBe("catalog.problem.values.too_many");
    expect(problemKey(refused({ field: "pictures.0", rule: "not_a_picture" }))).toBe("catalog.problem.pictures.not_a_picture");
    expect(problemKey(refused({ field: "sku", rule: "taken" }))).toBe("catalog.problem.sku.taken");
    // A section's document is named by its language.
    expect(problemKey(refused({ field: "sections.0.content.ar", rule: "bad_link" }))).toBe("catalog.problem.document.bad_link");
    expect(problemKey(refused({ field: "sections.2.content", rule: "not_a_picture" }))).toBe("catalog.problem.content.not_a_picture");
  });

  it("skips a detail it has no text for, and falls back to the error's own text", () => {
    expect(problemKey(refused({ field: "price", rule: "max" }, { field: "salePrice", rule: "under_price" }))).toBe("catalog.problem.salePrice.under_price");
    expect(problemKey(refused({ field: "price", rule: "max" }))).toBe("error.validation_failed");
    expect(problemKey(new ApiError(409, "product_archived", "r1"))).toBe("error.product_archived");
    expect(problemKey(new Error("offline"))).toBe(problemKey(null));
  });
});

import { ApiError } from "@orvia/api-client";
import { describe, expect, it } from "vitest";
import { placeServerError } from "./server-errors";

const fields = ["displayName", "username", "role", "password"];

describe("placeServerError", () => {
  it("puts an error code that belongs to a field under that field", () => {
    const error = new ApiError(409, "username_taken");
    expect(placeServerError(error, fields, { fields: { username_taken: "username" } })).toEqual([
      { name: "username", message: "error.username_taken" },
    ]);
  });

  it("puts validation details under the fields the form has, once each", () => {
    const error = new ApiError(400, "validation_failed", "r1", [
      { field: "password", rule: "minLength" },
      { field: "password", rule: "maxLength" },
      { field: "username", rule: "matches" },
    ]);
    expect(placeServerError(error, fields)).toEqual([
      { name: "password", message: "validation.invalid" },
      { name: "username", message: "validation.invalid" },
    ]);
  });

  it("falls back to the root line for anything no field shows", () => {
    expect(placeServerError(new ApiError(400, "validation_failed", "r1", [{ field: "nickname", rule: "isString" }]), fields)).toEqual([
      { name: "root", message: "error.validation_failed" },
    ]);
    expect(placeServerError(new ApiError(429, "rate_limited"), fields)).toEqual([{ name: "root", message: "error.rate_limited" }]);
    expect(placeServerError(new TypeError("Failed to fetch"), fields)).toEqual([{ name: "root", message: "error.unknown" }]);
  });
});

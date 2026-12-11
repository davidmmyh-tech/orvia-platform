import { describe, expect, it } from "vitest";
import { resetPasswordSchema, toResetPasswordRequest } from "./reset-password.schema";

describe("reset password request", () => {
  it("leaves an empty password out, so the API generates one", () => {
    expect(toResetPasswordRequest(resetPasswordSchema.parse({ password: "" }))).toEqual({
      password: undefined,
    });
  });

  it("refuses a chosen password under 12 characters", () => {
    expect(resetPasswordSchema.safeParse({ password: "short" }).error?.issues[0]?.message).toBe(
      "validation.passwordLength",
    );
  });
});

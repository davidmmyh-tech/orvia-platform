import { describe, expect, it } from "vitest";
import { email, newPassword } from "./fields";

describe("dashboard field rules", () => {
  it("trims an email and refuses one without an @", () => {
    expect(email.parse("  owner@example.test ")).toBe("owner@example.test");
    expect(email.safeParse("owner").error?.issues[0]?.message).toBe("validation.email");
    expect(email.safeParse("").error?.issues[0]?.message).toBe("validation.required");
  });

  it("asks for 12 to 128 characters in a new password", () => {
    expect(newPassword.safeParse("short").success).toBe(false);
    expect(newPassword.safeParse("x".repeat(12)).success).toBe(true);
    expect(newPassword.safeParse("x".repeat(129)).success).toBe(false);
  });
});

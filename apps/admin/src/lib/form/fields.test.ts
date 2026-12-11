import { describe, expect, it } from "vitest";
import { z } from "zod";
import { displayName, newPassword, optionalNewPassword, passwordMismatch, passwordsMatch, username } from "./fields";

const firstError = (schema: z.ZodType, value: unknown) => schema.safeParse(value).error?.issues[0]?.message;

describe("form field rules", () => {
  it("normalizes usernames like the API, and explains bad ones", () => {
    expect(username.parse("  Test-Owner ")).toBe("test-owner");
    expect(firstError(username, "no spaces")).toBe("validation.username");
    expect(firstError(username, "ab")).toBe("validation.username");
  });

  it("requires a trimmed display name of at most 80 characters", () => {
    expect(firstError(displayName, "   ")).toBe("validation.required");
    expect(firstError(displayName, "x".repeat(81))).toBe("validation.tooLong");
    expect(displayName.parse("  Test Owner ")).toBe("Test Owner");
  });

  it("needs 12 to 128 characters for a new password; empty means generated where optional", () => {
    expect(firstError(newPassword, "short")).toBe("validation.passwordLength");
    expect(firstError(newPassword, "x".repeat(129))).toBe("validation.passwordLength");
    expect(optionalNewPassword.parse("")).toBe("");
    expect(firstError(optionalNewPassword, "short")).toBe("validation.passwordLength");
  });

  it("puts a password mismatch on the confirm field", () => {
    const schema = z.object({ password: newPassword, confirm: z.string() }).refine(passwordsMatch, passwordMismatch);
    const issue = schema.safeParse({ password: "a-good-password-1", confirm: "something-else-1" }).error?.issues[0];
    expect(issue).toMatchObject({ path: ["confirm"], message: "validation.passwordMismatch" });
    expect(schema.safeParse({ password: "a-good-password-1", confirm: "a-good-password-1" }).success).toBe(true);
  });
});

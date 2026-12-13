import { describe, expect, it } from "vitest";
import { existingUserSchema, newPersonSchema } from "./accept-invite.schema";

describe("accept-invite schemas", () => {
  it("a new person needs a name and a 12-character password typed twice", () => {
    const result = newPersonSchema.safeParse({ name: " ", password: "short", confirm: "other" });
    expect(result.error?.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["name", "validation.required"],
      ["password", "validation.passwordLength"],
      ["confirm", "validation.passwordMismatch"],
    ]);
    expect(
      newPersonSchema.safeParse({
        name: "Test Member",
        password: "a-long-password-1",
        confirm: "different-pass-1",
      }).error?.issues[0],
    ).toMatchObject({ path: ["confirm"], message: "validation.passwordMismatch" });
  });

  it("an existing user needs any password", () => {
    expect(existingUserSchema.safeParse({ password: "" }).success).toBe(false);
    expect(existingUserSchema.safeParse({ password: "x" }).success).toBe(true);
  });
});

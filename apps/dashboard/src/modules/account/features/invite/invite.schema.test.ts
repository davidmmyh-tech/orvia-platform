import { describe, expect, it } from "vitest";
import { inviteSchema } from "./invite.schema";

describe("inviteSchema", () => {
  it("needs an email and at least one workspace", () => {
    const result = inviteSchema.safeParse({ email: "", workspaceIds: [] });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["email", "validation.required"],
      ["workspaceIds", "validation.pickOne"],
    ]);
  });

  it("trims the email", () => {
    expect(inviteSchema.parse({ email: " person@example.test ", workspaceIds: ["w1"] }).email).toBe(
      "person@example.test",
    );
  });
});

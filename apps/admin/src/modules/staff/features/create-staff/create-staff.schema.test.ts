import { describe, expect, it } from "vitest";
import { createStaffSchema, toCreateStaffRequest } from "./create-staff.schema";

describe("staff form requests", () => {
  it("leaves an empty password out, so the API generates one", () => {
    const values = createStaffSchema.parse({
      displayName: "Test Editor",
      username: "Test-Editor-1",
      role: "editor",
      password: "",
    });
    expect(toCreateStaffRequest(values)).toEqual({
      displayName: "Test Editor",
      username: "test-editor-1",
      role: "editor",
      password: undefined,
    });
  });

  it("refuses a chosen password under 12 characters", () => {
    const result = createStaffSchema.safeParse({
      displayName: "X",
      username: "test-editor-1",
      role: "editor",
      password: "short",
    });
    expect(result.error?.issues[0]).toMatchObject({
      path: ["password"],
      message: "validation.passwordLength",
    });
  });
});

import { describe, expect, it } from "vitest";
import { emptySetup, setupSchema, toSetupRequest } from "./setup.schema";

const filled = {
  ...emptySetup,
  displayName: " Test Owner ",
  username: "Test-Owner",
  password: "owner-password-123",
  confirm: "owner-password-123",
};

describe("setup schema", () => {
  it("needs the token on a server only", () => {
    expect(setupSchema({ tokenRequired: false }).safeParse(filled).success).toBe(true);
    const onServer = setupSchema({ tokenRequired: true }).safeParse(filled);
    expect(onServer.error?.issues[0]).toMatchObject({
      path: ["setupToken"],
      message: "validation.required",
    });
  });

  it("sends a normalized account, without the confirm field, and the token only when needed", () => {
    const values = setupSchema({ tokenRequired: false }).parse(filled);
    expect(toSetupRequest(values, { tokenRequired: false })).toEqual({
      username: "test-owner",
      displayName: "Test Owner",
      password: "owner-password-123",
    });
    expect(toSetupRequest({ ...values, setupToken: "t" }, { tokenRequired: true })).toMatchObject({
      setupToken: "t",
    });
  });
});

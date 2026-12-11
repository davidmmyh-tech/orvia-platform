import { checkSetupAccess } from "./setup-token";

const token = "a-long-enough-setup-token-for-tests-0001";

describe("checkSetupAccess", () => {
  it("needs no token locally", () => {
    expect(checkSetupAccess({ isLocal: true })).toBe("allowed");
  });

  it("is closed on a server without SETUP_TOKEN, whatever is sent", () => {
    expect(checkSetupAccess({ isLocal: false })).toBe("closed");
    expect(checkSetupAccess({ isLocal: false, given: token })).toBe("closed");
  });

  it("allows the configured token on a server", () => {
    expect(checkSetupAccess({ isLocal: false, configured: token, given: token })).toBe("allowed");
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["wrong", "a-long-enough-setup-token-for-tests-0002"],
    ["a prefix", token.slice(0, 10)],
  ])("refuses a %s token", (_, given) => {
    expect(checkSetupAccess({ isLocal: false, configured: token, given })).toBe("token_invalid");
  });
});

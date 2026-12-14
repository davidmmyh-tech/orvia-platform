import type { AuthenticatedUser } from "./authenticated-user";
import { assertRecentPassword, REAUTH_WINDOW_MS } from "./recent-password";

const user = (confirmedAt: Date): AuthenticatedUser => ({ id: "u1", email: "owner@example.test", name: "Test Owner", locale: "en", session: { id: "s1", confirmedAt } });

describe("assertRecentPassword", () => {
  const confirmed = new Date("2026-01-05T09:00:00.000Z");

  it("lets an action through within 10 minutes of typing the password", () => {
    expect(() => assertRecentPassword(user(confirmed), new Date(confirmed.getTime() + REAUTH_WINDOW_MS))).not.toThrow();
  });

  it("asks for the password again after that", () => {
    expect(() => assertRecentPassword(user(confirmed), new Date(confirmed.getTime() + REAUTH_WINDOW_MS + 1))).toThrow(
      expect.objectContaining({ errorCode: "reauth_required" }),
    );
  });
});

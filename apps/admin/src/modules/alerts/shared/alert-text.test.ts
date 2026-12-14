import { describe, expect, it } from "vitest";
import { alertText, alertTone } from "./alert-text";
import type { StaffAlert } from "./alerts.service";

const alert = (kind: StaffAlert["kind"], detail: StaffAlert["detail"]): StaffAlert => ({ id: "00000000-0000-4000-8000-000000000001", kind, detail, raisedAt: "2026-01-05T09:00:00.000Z", emailed: true });

describe("alert text", () => {
  it("says what happened with the amounts in dollars", () => {
    expect(alertText(alert("ai_daily_cap_reached", { spentMicroUsd: 20_400_000, capMicroUsd: 20_000_000 }))).toBe("The daily AI cap was reached: $20.40 of $20.00. New AI actions are refused until the next day (UTC).");
    expect(alertText(alert("ai_balance_low", { balanceMicroUsd: 4_000_000, thresholdMicroUsd: 5_000_000 }))).toContain("$4.00, below the alert level of $5.00");
    expect(alertText(alert("ai_balance_empty", { balanceMicroUsd: 0 }))).toContain("is empty ($0.00)");
    expect(alertText(alert("ai_balance_check_failed", { errorCode: "provider_auth_failed" }))).toContain("(provider_auth_failed)");
  });

  it("does not break on a detail it does not know", () => {
    expect(alertText(alert("ai_balance_low", {}))).toContain("an unknown amount");
    expect(alertText(alert("ai_balance_check_failed", {}))).toContain("(unknown error)");
  });

  it("shows what stops AI as an error and the rest as a warning", () => {
    expect(alertTone(alert("ai_daily_cap_reached", {}))).toBe("destructive");
    expect(alertTone(alert("ai_balance_empty", {}))).toBe("destructive");
    expect(alertTone(alert("ai_balance_low", {}))).toBe("warning");
    expect(alertTone(alert("ai_balance_check_failed", {}))).toBe("warning");
  });
});

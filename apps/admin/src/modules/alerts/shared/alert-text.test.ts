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

  it("says what the cost alerts are about, with the model and the amounts", () => {
    expect(alertText(alert("ai_media_price_changed", { model: "test:image@1", highestBefore: 10_000, highestAfter: 25_000 }))).toBe(
      "The published prices of test:image@1 changed. Its highest listed price went from $0.010000 to $0.025000. Holds use the new prices from now.",
    );
    expect(alertText(alert("ai_rate_changed", { model: "test:model@1", inputBefore: 1_000_000, inputAfter: 1_000_000, outputBefore: 5_000_000, outputAfter: 6_000_000 }))).toContain("test:model@1 changed. Per million tokens, input: $1.00 to $1.00; output: $5.00 to $6.00.");
    expect(alertText(alert("ai_rates_unreadable", { model: "test:model@1", errorCode: "provider_unreachable" }))).toContain("test:model@1 could not be read (provider_unreachable)");
    expect(alertText(alert("ai_cost_above_hold", { model: "test:model@1", holdMicroUsd: 1_100, costMicroUsd: 5_000_000 }))).toContain("cost $5.000000, more than the $0.001100 held");
    expect(alertText(alert("ai_call_refused", { model: "test:model@1", errorCode: "provider_invalid_request", vendorCode: "invalidModel" }))).toContain("(provider_invalid_request, invalidModel)");
    expect(alertText(alert("ai_spend_mismatch", { day: "2026-01-05", model: "test:model@1", oursMicroUsd: 2_000_000, theirsMicroUsd: 2_500_000 }))).toContain("2026-01-05, test:model@1: Orvistra counted $2.00, the provider billed $2.50.");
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

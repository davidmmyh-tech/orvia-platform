import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { OnboardingNumbers } from "./onboarding-numbers";

describe("OnboardingNumbers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the accounts onboarding and the step they wait at", async () => {
    mockApi({ "GET /v1/admin/onboarding/summary": () => ok({ onboarding: 3, atStep: { team: 0, brief: 2, brand: 1, store: 0, finish: 0 }, finishedLast7Days: 4, medianMinutes: 18, flagOn: false }) });
    renderWithApp(<OnboardingNumbers />);
    expect(await screen.findByText("Business brief 2, Brand kit 1")).toBeInTheDocument();
    expect(screen.getByText("18 min")).toBeInTheDocument();
    expect(screen.getByText(/The flag onboarding is off/)).toBeInTheDocument();
  });
});

import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AccountOnboardingSection } from "./account-onboarding.section";

const STATE = "/v1/admin/customer-accounts/a1/onboarding";
const steps = [
  { key: "team", done: true },
  { key: "brief", done: false },
  { key: "brand", done: false },
  { key: "store", done: false },
];
const onboarding = { state: "onboarding", onboarding: { workspaceId: "w1", steps, next: "brief" }, startedAt: "2026-12-20T09:00:00.000Z", onboardedAt: null };

describe("AccountOnboardingSection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows where the owner waits, and skips it for them", async () => {
    let state: object = onboarding;
    mockApi({
      [`GET ${STATE}`]: () => ok(state),
      [`POST ${STATE}/skip`]: () => {
        state = { ...onboarding, state: "finished", onboarding: null, onboardedAt: "2026-12-23T10:00:00.000Z" };
        return { status: 204 };
      },
      "GET /v1/admin/onboarding/summary": () => ok({ onboarding: 0, atStep: { team: 0, brief: 0, brand: 0, store: 0, finish: 0 }, finishedLast7Days: 1, medianMinutes: 5, flagOn: true }),
    });
    renderWithApp(<AccountOnboardingSection accountId="a1" />);
    expect(await screen.findByText("Waiting at: Business brief")).toBeInTheDocument();
    expect(screen.getByText(/Done: Meet the team\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Skip onboarding" }));
    expect(await screen.findByText("Finished")).toBeInTheDocument();
  });

  it("says when it was not required, and when it could not be read", async () => {
    let fail = true;
    mockApi({ [`GET ${STATE}`]: () => (fail ? apiError(403, "forbidden") : ok({ state: "not_required", onboarding: null, startedAt: null, onboardedAt: null })) });
    renderWithApp(<AccountOnboardingSection accountId="a1" />);
    await screen.findByRole("button", { name: "Try again" });
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Not required/)).toBeInTheDocument();
  });
});

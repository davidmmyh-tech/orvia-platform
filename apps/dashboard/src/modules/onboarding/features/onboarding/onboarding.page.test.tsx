import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { apiError, mockApi, renderWithApp } from "@/test/render";
import type { Onboarding } from "../../shared/onboarding.service";
import { OnboardingPage } from "./onboarding.page";
import { stepToShow } from "./onboarding.schema";

const KEYS = ["team", "brief", "brand", "store"] as const;
const onboarding = (done: boolean[]): Onboarding => ({ workspaceId: "w1", steps: KEYS.map((key, i) => ({ key, done: done[i]! })), next: null });
const ME = "/v1/auth/me";

function Page({ state, step, onGo = vi.fn(), onFinished = vi.fn() }: { state: Onboarding; step?: (typeof KEYS)[number]; onGo?: () => void; onFinished?: () => void }) {
  return (
    <OnboardingPage
      accountId="a1"
      workspaceId="w1"
      workspaceName="Test Business 1"
      onboarding={state}
      shown={stepToShow(state, step)}
      onGo={onGo}
      onFinished={onFinished}
      steps={{ brief: <p>The brief</p>, brand: <p>The brand</p>, store: <p>The store</p> }}
    />
  );
}

describe("OnboardingPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("opens on meeting the team; Continue marks it and goes to the brief", async () => {
    const requests = mockApi({ "POST /v1/accounts/a1/onboarding/intro": () => ({ status: 204 }), [`GET ${ME}`]: () => ({ status: 200, body: { data: null } }) });
    const onGo = vi.fn();
    renderWithApp(<Page state={onboarding([false, false, false, false])} onGo={onGo} />);
    expect(screen.getByRole("heading", { level: 1, name: "Meet your team" })).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
    expect(screen.getByText("Store manager")).toBeInTheDocument();
    // A later step cannot be opened yet.
    expect(screen.getByRole("button", { name: "Your brand: Comes after the steps before it" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(onGo).toHaveBeenCalledWith("brief"));
    expect(requests.some((r) => r.method === "POST" && r.url.endsWith("/onboarding/intro"))).toBe(true);
  });

  it("shows a step's own screen and keeps Next off until the API says it is done", () => {
    const onGo = vi.fn();
    const first = renderWithApp(<Page state={onboarding([true, false, false, false])} onGo={onGo} />);
    expect(screen.getByText("The brief")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Finish the four required sections to go on.");
    first.unmount();

    renderWithApp(<Page state={onboarding([true, true, false, false])} step="brief" onGo={onGo} />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onGo).toHaveBeenCalledWith("brand");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onGo).toHaveBeenCalledWith("team");
  });

  it("finishes once every step is done, and says so when finishing fails", async () => {
    let fail = true;
    mockApi({
      "POST /v1/accounts/a1/onboarding/finish": () => (fail ? apiError(409, "onboarding_incomplete") : { status: 204 }),
      [`GET ${ME}`]: () => ({ status: 200, body: { data: null } }),
    });
    const onFinished = vi.fn();
    renderWithApp(<Page state={onboarding([true, true, true, true])} onFinished={onFinished} />);
    expect(screen.getByRole("heading", { level: 1, name: "Your workspace is ready" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open your Team lead's chat" }));
    expect(await screen.findByText("A step of setting up isn't done yet. Finish it, then try again.")).toBeInTheDocument();
    expect(onFinished).not.toHaveBeenCalled();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Open your Team lead's chat" }));
    await waitFor(() => expect(onFinished).toHaveBeenCalled());
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    renderWithApp(<Page state={onboarding([false, false, false, false])} />);
    expect(await screen.findByRole("heading", { level: 1, name: "اتعرّف على فريقك" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "كمّل" })).toBeInTheDocument();
  });
});

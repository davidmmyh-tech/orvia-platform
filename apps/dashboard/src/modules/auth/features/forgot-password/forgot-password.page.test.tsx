import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, renderWithApp } from "@/test/render";
import { ForgotPasswordPage } from "./forgot-password.page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, search }: { children: React.ReactNode; search?: Record<string, string> }) => (
    <a href={`?${new URLSearchParams(search).toString()}`}>{children}</a>
  ),
}));

const send = () => {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Send link" }));
};

const sentBody = (requests: Request[]) => requests.find((each) => each.url.endsWith("/password-reset"))!.clone().json();

describe("ForgotPasswordPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends a plan chosen before with the request, and keeps it on the way back", async () => {
    const requests = mockApi({ "POST /v1/auth/password-reset": () => ({ status: 204 }) });
    const chosen = { packageKey: "starter", period: "month_1" as const, workspaces: 2 };
    renderWithApp(<ForgotPasswordPage chosen={chosen} />);
    send();
    await screen.findByRole("status");
    expect(await sentBody(requests)).toEqual({ email: "owner@example.test", plan: chosen });
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "?plan=starter&period=month_1&workspaces=2");
  });

  it("sends only the email when no plan was chosen", async () => {
    const requests = mockApi({ "POST /v1/auth/password-reset": () => ({ status: 204 }) });
    renderWithApp(<ForgotPasswordPage />);
    send();
    await screen.findByRole("status");
    expect(await sentBody(requests)).toEqual({ email: "owner@example.test" });
  });
});

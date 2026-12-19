import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { StartAccountCard } from "./start-account.card";
import { ownsNoAccount } from "./start-account.schema";

const started = { accountId: "a9", workspaceId: "w9" };

// The country is picked as a person does: open the picker, type part of the name, press Enter.
function fill(country = "Country", search = "Search countries", egypt = "Egypt") {
  fireEvent.change(screen.getByLabelText(/Business name|اسم النشاط التجاري/), {
    target: { value: "Test Business 7" },
  });
  fireEvent.click(screen.getByLabelText(country));
  const box = screen.getByLabelText(search);
  fireEvent.change(box, { target: { value: egypt } });
  fireEvent.keyDown(box, { key: "Enter" });
}

describe("StartAccountCard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("starts the account with the business and country, then hands over its workspace", async () => {
    const requests = mockApi({ "POST /v1/me/account": () => ok(started, 201) });
    const onStarted = vi.fn();
    renderWithApp(<StartAccountCard onStarted={onStarted} />);
    fireEvent.click(screen.getByRole("button", { name: "Start your account" }));
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Start account" }));

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith("w9"));
    const body = await requests.find((r) => r.url.endsWith("/v1/me/account"))!.json();
    expect(body).toEqual({ businessName: "Test Business 7", country: "EG" });
  });

  it("checks the fields before sending, and shows a refusal in the dialog", async () => {
    const requests = mockApi({
      "POST /v1/me/account": () => apiError(409, "account_already_owned"),
    });
    renderWithApp(<StartAccountCard startOpen onStarted={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Start account" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Business name")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(screen.getByLabelText("Country")).toHaveAttribute("aria-invalid", "true");
    expect(requests.some((r) => r.url.endsWith("/v1/me/account"))).toBe(false);

    fill();
    fireEvent.click(screen.getByRole("button", { name: "Start account" }));
    expect(
      await screen.findByText("You already have an account of your own."),
    ).toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    renderWithApp(<StartAccountCard startOpen onStarted={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "ابدأ حسابك الخاص", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "بدء الحساب" })).toBeInTheDocument();
  });

  it("is only for someone who owns no account", () => {
    expect(ownsNoAccount({ accounts: [] })).toBe(true);
    expect(ownsNoAccount({ accounts: [{ role: "member" }, { role: "admin" }] })).toBe(true);
    expect(ownsNoAccount({ accounts: [{ role: "member" }, { role: "owner" }] })).toBe(false);
  });
});

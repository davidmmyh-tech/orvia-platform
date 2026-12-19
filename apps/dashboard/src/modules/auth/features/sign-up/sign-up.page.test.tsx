import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flagsOn } from "@/test/me-fixtures";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { SignUpPage } from "./sign-up.page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

// The country is picked as a person does: open the picker, type part of the name, press Enter.
function fill(
  labels: Record<"name" | "email" | "password" | "confirm" | "business" | "country" | "search" | "egypt", string>,
) {
  fireEvent.change(screen.getByLabelText(labels.name), { target: { value: "Test Owner" } });
  fireEvent.change(screen.getByLabelText(labels.email), {
    target: { value: "owner@example.test" },
  });
  fireEvent.change(screen.getByLabelText(labels.password), {
    target: { value: "test-password-123" },
  });
  fireEvent.change(screen.getByLabelText(labels.confirm), {
    target: { value: "test-password-123" },
  });
  fireEvent.change(screen.getByLabelText(labels.business), {
    target: { value: "Test Business 1" },
  });
  fireEvent.click(screen.getByLabelText(labels.country));
  const search = screen.getByLabelText(labels.search);
  fireEvent.change(search, { target: { value: labels.egypt } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(screen.getByLabelText(labels.country)).toHaveTextContent(labels.egypt);
}

const en = {
  name: "Your name",
  email: "Email",
  password: "Password",
  confirm: "Confirm password",
  business: "Business name",
  country: "Country",
  search: "Search countries",
  egypt: "Egypt",
};

describe("SignUpPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("sends the form with the page's language, then says to check the email", async () => {
    const requests = mockApi({ "POST /v1/auth/register": () => ({ status: 204 }) });
    renderWithApp(<SignUpPage />);
    fill(en);
    fireEvent.click(screen.getByText("Create account", { selector: "button" }));

    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText(/We sent a link to owner@example.test/)).toBeInTheDocument();
    const body = await requests.find((r) => r.url.endsWith("/v1/auth/register"))!.json();
    expect(body).toEqual({
      name: "Test Owner",
      email: "owner@example.test",
      password: "test-password-123",
      businessName: "Test Business 1",
      country: "EG",
      locale: "en",
    });
  });

  it("checks the fields before sending anything", async () => {
    const requests = mockApi({});
    renderWithApp(<SignUpPage />);
    fireEvent.click(screen.getByText("Create account", { selector: "button" }));
    expect((await screen.findAllByText("Fill this in.")).length).toBeGreaterThanOrEqual(3);
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("says sign-up is closed, with no form, while the flag is off", async () => {
    mockApi({ "GET /v1/flags": () => ok({ ...flagsOn, customer_signup: false }) });
    renderWithApp(<SignUpPage />);
    expect(
      await screen.findByText("New sign-ups are paused for now. Try again later."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Create account", { selector: "button" })).not.toBeInTheDocument();
  });

  it("says when sign-up is paused", async () => {
    mockApi({ "POST /v1/auth/register": () => apiError(403, "signup_closed") });
    renderWithApp(<SignUpPage />);
    fill(en);
    fireEvent.click(screen.getByText("Create account", { selector: "button" }));
    expect(
      await screen.findByText("New sign-ups are paused for now. Try again later."),
    ).toBeInTheDocument();
  });

  it("works in Arabic, and sends ar as the language", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    const requests = mockApi({ "POST /v1/auth/register": () => ({ status: 204 }) });
    renderWithApp(<SignUpPage />);
    expect(screen.getByRole("heading", { name: "أنشئ حسابك في أورفيسترا" })).toBeInTheDocument();
    fill({
      name: "اسمك",
      email: "البريد الإلكتروني",
      password: "كلمة المرور",
      confirm: "تأكيد كلمة المرور",
      business: "اسم النشاط التجاري",
      country: "الدولة",
      search: "ابحث عن دولة",
      egypt: "مصر",
    });
    fireEvent.click(screen.getByText("إنشاء الحساب", { selector: "button" }));

    expect(await screen.findByRole("heading", { name: "تحقق من بريدك" })).toBeInTheDocument();
    await waitFor(() => expect(document.documentElement).toHaveAttribute("dir", "rtl"));
    expect((await requests.find((r) => r.url.endsWith("/v1/auth/register"))!.json()).locale).toBe(
      "ar",
    );
  });
});

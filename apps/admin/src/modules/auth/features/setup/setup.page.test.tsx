import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { SetupPage } from "./setup.page";

const local = { status: "open", tokenRequired: false } as const;
const server = { status: "open", tokenRequired: true } as const;
const profile = {
  id: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f",
  username: "owner",
  displayName: "Test Owner",
  role: "admin",
};

const en = {
  token: "Setup token",
  name: "Your name",
  username: "Username",
  password: "Password",
  confirm: "Confirm password",
  submit: "Create admin account",
};

function fill(values: Partial<Record<keyof typeof en, string>>, labels = en) {
  for (const [field, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(labels[field as keyof typeof en]), {
      target: { value },
    });
  }
}

const account = {
  name: "Test Owner",
  username: "owner",
  password: "owner-password-123",
  confirm: "owner-password-123",
};

describe("SetupPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("creates the first admin and moves on, without a token locally", async () => {
    const requests = mockApi({ "POST /v1/admin/auth/setup": () => ok(profile, 201) });
    const onDone = vi.fn();
    renderWithApp(<SetupPage status={local} onDone={onDone} />);

    expect(screen.queryByLabelText(en.token)).not.toBeInTheDocument();
    fill(account);
    fireEvent.click(screen.getByRole("button", { name: en.submit }));

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    // This browser now knows setup is done, so sign-in will not ask again.
    expect(window.localStorage.getItem("orvia-admin-setup-done")).toBe("1");
    const setup = requests.find((r) => r.url.endsWith("/v1/admin/auth/setup"))!;
    expect(await setup.json()).toEqual({
      username: "owner",
      displayName: "Test Owner",
      password: "owner-password-123",
    });
  });

  it("asks for the setup token on a server, and says when it is wrong", async () => {
    const requests = mockApi({ "POST /v1/admin/auth/setup": () => apiError(403, "setup_token_invalid") });
    const onDone = vi.fn();
    renderWithApp(<SetupPage status={server} onDone={onDone} />);

    // Without the token, the form says so and sends nothing.
    fill(account);
    fireEvent.click(screen.getByRole("button", { name: en.submit }));
    expect(await screen.findByText("Fill this in.")).toBeInTheDocument();
    expect(requests.filter((r) => r.url.endsWith("/v1/admin/auth/setup"))).toHaveLength(0);

    fill({ token: "wrong-token" });
    fireEvent.click(screen.getByRole("button", { name: en.submit }));

    expect(
      await screen.findByText("That setup token doesn't match. Check it and try again."),
    ).toBeInTheDocument();
    const setup = requests.find((r) => r.url.endsWith("/v1/admin/auth/setup"))!;
    expect(await setup.json()).toMatchObject({ setupToken: "wrong-token" });
    expect(onDone).not.toHaveBeenCalled();
  });

  it("sends nothing until the passwords match and are long enough, and says why", async () => {
    const requests = mockApi({ "POST /v1/admin/auth/setup": () => ok(profile, 201) });
    const onDone = vi.fn();
    renderWithApp(<SetupPage status={local} onDone={onDone} />);
    const submit = () => fireEvent.click(screen.getByRole("button", { name: en.submit }));

    fill({ ...account, confirm: "something-else-123" });
    submit();
    expect(await screen.findByText("The passwords don't match.")).toBeInTheDocument();
    expect(screen.getByLabelText(en.confirm)).toHaveAttribute("aria-invalid", "true");

    fill({ password: "short", confirm: "short" });
    submit();
    expect(await screen.findByText("Use 12 to 128 characters.")).toBeInTheDocument();
    expect(requests.filter((r) => r.url.endsWith("/v1/admin/auth/setup"))).toHaveLength(0);

    fill({ password: account.password, confirm: account.password });
    submit();
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });

  it("explains a closed setup instead of showing the form", () => {
    renderWithApp(
      <SetupPage status={{ status: "closed", tokenRequired: true }} onDone={vi.fn()} />,
    );
    expect(screen.getByText(/Setup isn't open on this server/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: en.submit })).not.toBeInTheDocument();
  });

  it("works in Arabic, right to left, including errors", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "POST /v1/admin/auth/setup": () => apiError(409, "setup_done") });
    renderWithApp(<SetupPage status={server} onDone={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "إعداد إدارة أورفيا" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    const ar = {
      token: "رمز الإعداد",
      name: "اسمك",
      username: "اسم المستخدم",
      password: "كلمة المرور",
      confirm: "تأكيد كلمة المرور",
      submit: "إنشاء حساب المسؤول",
    };
    fill({ ...account, token: "a-setup-token" }, ar);
    fireEvent.click(screen.getByRole("button", { name: ar.submit }));

    expect(
      await screen.findByText("تم الإعداد بالفعل. سجّل الدخول بدلًا من ذلك."),
    ).toBeInTheDocument();
  });
});

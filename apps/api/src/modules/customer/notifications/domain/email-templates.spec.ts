import { type EmailMessage, renderEmail } from "./email-templates";

const message = (overrides: Partial<EmailMessage> = {}): EmailMessage =>
  ({ template: "verify_email", to: "owner@example.test", locale: "en", params: { name: "Test Owner", link: "http://dashboard.test/verify-email#token=abc" }, ...overrides }) as EmailMessage;

describe("renderEmail", () => {
  it("puts the link in the HTML and the text", () => {
    const { subject, html, text } = renderEmail(message());
    expect(subject).toBe("Confirm your email for Orvia");
    expect(html).toContain('href="http://dashboard.test/verify-email#token=abc"');
    expect(text).toContain("http://dashboard.test/verify-email#token=abc");
    expect(html).toContain('lang="en" dir="ltr"');
  });

  it("writes Arabic right to left", () => {
    const { subject, html } = renderEmail(message({ locale: "ar" }));
    expect(subject).toBe("أكّد بريدك الإلكتروني في أورفيا");
    expect(html).toContain('lang="ar" dir="rtl"');
  });

  it("escapes values, so a name cannot inject HTML", () => {
    const { html } = renderEmail(message({ params: { name: '<script>alert("x")</script>', link: "http://dashboard.test/x" } } as Partial<EmailMessage>));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("renders every template in both languages", () => {
    const params = {
      name: "Test Owner",
      inviterName: "Test Owner",
      fromName: "Test Owner",
      ownerName: "Test Owner",
      reason: "payment_issue",
      message: "Test note",
      toName: "Test Owner",
      workspaces: "Test Business 1",
      workspace: "Test Business 1",
      dueAt: "2026-12-26T00:00:00.000Z",
      userGoes: true,
      link: "http://dashboard.test/l",
      signInLink: "http://dashboard.test/sign-in",
      resetLink: "http://dashboard.test/forgot-password",
    };
    const templates = ["verify_email", "signup_attempt_existing", "password_reset", "password_changed", "sign_in_blocked", "confirm_email_change", "email_change_existing", "email_changed", "invite", "member_removed", "role_changed", "workspace_deleted", "account_deletion_started", "account_deletion_canceled", "account_deleted", "user_deleted"] as const;
    for (const template of templates) {
      for (const locale of ["en", "ar"] as const) {
        const { subject, text } = renderEmail({ template, to: "owner@example.test", locale, params } as unknown as EmailMessage);
        expect(subject.length).toBeGreaterThan(0);
        expect(text).toContain("Test Owner");
      }
    }
  });
});

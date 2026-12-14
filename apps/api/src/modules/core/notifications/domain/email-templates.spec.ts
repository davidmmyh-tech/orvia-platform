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
      expiresOn: "2026-12-26T00:00:00.000Z",
      link: "http://dashboard.test/l",
      signInLink: "http://dashboard.test/sign-in",
      resetLink: "http://dashboard.test/forgot-password",
    };
    const templates = ["verify_email", "signup_attempt_existing", "password_reset", "password_changed", "sign_in_blocked", "confirm_email_change", "email_change_existing", "email_changed", "invite", "member_removed", "role_changed", "workspace_deleted", "account_deletion_started", "account_deletion_canceled", "account_deleted", "user_deleted", "export_ready"] as const;
    for (const template of templates) {
      for (const locale of ["en", "ar"] as const) {
        const { subject, text } = renderEmail({ template, to: "owner@example.test", locale, params } as unknown as EmailMessage);
        expect(subject.length).toBeGreaterThan(0);
        expect(text).toContain("Test Owner");
      }
    }
  });

  it("tells the owner of a gift in both languages: what it is, and staff's note when there is one", () => {
    const gift = (feature: string, quantity: number, locale: "en" | "ar", message: string | null = null) =>
      renderEmail({ template: "gift_received", to: "owner@example.test", locale, params: { name: "Test Owner", feature, quantity, message, link: "http://dashboard.test/l" } } as unknown as EmailMessage);
    expect(gift("aiCredits", 1500, "en").subject).toBe("A gift from Orvia for your account");
    expect(gift("aiCredits", 1500, "en").text).toContain("1,500 AI credits. They never expire");
    expect(gift("storageMb", 500, "en").text).toContain("500 MB of extra storage");
    expect(gift("users", 1, "en").text).toContain("room for 1 more person");
    expect(gift("workspaces", 2, "en").text).toContain("2 more workspaces");
    expect(gift("users", 2, "en").text).not.toContain("A note from our team");
    expect(gift("users", 2, "en", "Sorry for Tuesday.").text).toContain("A note from our team: Sorry for Tuesday.");
    for (const feature of ["aiCredits", "storageMb", "users", "workspaces"]) {
      const { subject, text } = gift(feature, 3, "ar", "شكرًا لصبركم.");
      expect(subject).toBe("هدية من أورفيا لحسابك");
      expect(text).toContain("Test Owner");
      expect(text).toContain("ملاحظة من فريقنا: شكرًا لصبركم.");
    }
  });

  it("renders every billing email in both languages, with the amount and the test label", () => {
    const params = {
      name: "Test Owner",
      packageName: "Test starter",
      period: "month_3",
      amount: 34_900,
      currency: "EGP",
      receiptNumber: "2026-000001",
      endsOn: "2026-04-05T09:00:00.000Z",
      renewsOn: "2026-04-05T09:00:00.000Z",
      retryOn: "2026-04-06T09:00:00.000Z",
      reason: "renewal_failed",
      test: true,
      link: "http://dashboard.test/l",
    };
    const templates = ["subscription_started", "payment_received", "payment_failed", "renewal_changing", "subscription_ending", "subscription_canceled", "refund_requested", "refund_refunded", "refund_refused"] as const;
    for (const template of templates) {
      for (const locale of ["en", "ar"] as const) {
        const { subject, text } = renderEmail({ template, to: "owner@example.test", locale, params } as unknown as EmailMessage);
        expect(subject.length).toBeGreaterThan(0);
        expect(text).toContain("Test Owner");
      }
    }
    const started = renderEmail({ template: "subscription_started", to: "owner@example.test", locale: "en", params } as unknown as EmailMessage).text;
    expect(started).toContain("EGP");
    expect(started).toContain("349");
    expect(started).toContain("TEST: no money was taken");
    expect(renderEmail({ template: "payment_failed", to: "o@example.test", locale: "en", params: { ...params, retryOn: null } } as unknown as EmailMessage).text).toContain("plan has ended");
  });
});

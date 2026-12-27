import { type EmailMessage, renderEmail } from "./email-templates";

const message = (overrides: Partial<EmailMessage> = {}): EmailMessage =>
  ({ template: "verify_email", to: "owner@example.test", locale: "en", params: { name: "Test Owner", link: "http://dashboard.test/verify-email#token=abc" }, ...overrides }) as EmailMessage;

describe("renderEmail", () => {
  it("puts the link in the HTML and the text", () => {
    const { subject, html, text } = renderEmail(message());
    expect(subject).toBe("Confirm your email for Orvistra");
    expect(html).toContain('href="http://dashboard.test/verify-email#token=abc"');
    expect(text).toContain("http://dashboard.test/verify-email#token=abc");
    expect(html).toContain('lang="en" dir="ltr"');
  });

  it("writes Arabic right to left", () => {
    const { subject, html } = renderEmail(message({ locale: "ar" }));
    expect(subject).toBe("أكّد بريدك الإلكتروني في أورفيسترا");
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
    expect(gift("aiCredits", 1500, "en").subject).toBe("A gift from Orvistra for your account");
    expect(gift("aiCredits", 1500, "en").text).toContain("1,500 AI credits. They never expire");
    expect(gift("storageMb", 500, "en").text).toContain("500 MB of extra storage");
    expect(gift("users", 1, "en").text).toContain("room for 1 more person");
    expect(gift("workspaces", 2, "en").text).toContain("2 more workspaces");
    expect(gift("users", 2, "en").text).not.toContain("A note from our team");
    expect(gift("users", 2, "en", "Sorry for Tuesday.").text).toContain("A note from our team: Sorry for Tuesday.");
    for (const feature of ["aiCredits", "storageMb", "users", "workspaces"]) {
      const { subject, text } = gift(feature, 3, "ar", "شكرًا لصبركم.");
      expect(subject).toBe("هدية من أورفيسترا لحسابك");
      expect(text).toContain("Test Owner");
      expect(text).toContain("ملاحظة من فريقنا: شكرًا لصبركم.");
    }
  });

  it("renders the email for a line bought inside a period: what it adds, the days paid and when it renews", () => {
    const params = { name: "Test Owner", days: 15, endsOn: "2026-04-05T09:00:00.000Z", amount: 9_950, currency: "EGP", receiptNumber: "2026-000002", test: true, link: "http://dashboard.test/l" };
    const line = (feature: "workspaces" | "websites", locale: "en" | "ar", extra: object = {}) => renderEmail({ template: "line_bought", to: "owner@example.test", locale, params: { ...params, workspaces: 0, websites: 0, [feature]: 1, ...extra } } as unknown as EmailMessage);
    const workspace = line("workspaces", "en").text;
    expect(workspace).toContain("room for one more workspace");
    expect(workspace).toContain("15 days left until April 5, 2026");
    expect(workspace).toContain("part of your plan's next payment");
    expect(workspace).toContain("Receipt 2026-000002");
    expect(workspace).toContain("99.5");
    expect(workspace).toContain("TEST: no money was taken");
    expect(line("workspaces", "en", { days: 1 }).text).toContain("1 day left");
    expect(line("websites", "en").text).toContain("one more workspace's website");
    expect(line("workspaces", "en", { workspaces: 3, websites: 1 }).text).toMatch(/room for 3 more workspaces[\s\S]*one more workspace's website/);
    for (const feature of ["workspaces", "websites"] as const) {
      const { subject, text } = line(feature, "ar");
      expect(subject).toBe("الإضافة وصلت لباقتك في أورفيسترا");
      expect(text).toContain("Test Owner");
      expect(text).toContain("2026-000002");
    }
  });

  it("reminds the owner to pay the next period: the plan, each slot with its workspace's name, the total, and what it would lock", () => {
    const params = {
      name: "Test Owner",
      packageName: "Test starter",
      period: "month_1",
      endsOn: "2026-04-05T09:00:00.000Z",
      last: false,
      planAmount: 34_900,
      lines: [
        { feature: "workspaces", workspaceName: "Second shop", amount: 19_900 },
        { feature: "websites", workspaceName: null, amount: 29_900 },
      ],
      locking: 0,
      total: 84_700,
      currency: "EGP",
      link: "http://dashboard.test/l",
    };
    const notice = (locale: "en" | "ar", extra: object = {}) => renderEmail({ template: "renewal_due", to: "owner@example.test", locale, params: { ...params, ...extra } } as unknown as EmailMessage);
    const { text } = notice("en");
    expect(text).toContain("Your plan's paid period ends on April 5, 2026. To keep it, pay the next 1 month before then, in one payment of");
    expect(text).toContain("the plan ends");
    expect(text).toContain("847");
    expect(text).toContain("Test starter:");
    expect(text).toContain("Extra workspace (Second shop):");
    expect(text).toContain("Website (not in use yet):");
    expect(text).not.toContain("not in this payment");
    expect(notice("en", { locking: 1 }).text).toContain("1 workspace is not in this payment and will be locked when the new period starts. Nothing is deleted");
    expect(notice("en", { locking: 2 }).text).toContain("2 workspaces are not in this payment");
    expect(notice("en", { last: true }).subject).toBe("Your Orvistra plan ends tomorrow unless you pay");
    const blocks = { lines: [{ feature: "aiCredits", credits: 1_000, amount: 19_800 }] };
    expect(notice("en", blocks).text).toContain("1,000 extra AI credits a month:");
    expect(notice("ar", blocks).text).toContain("رصيد ذكاء اصطناعي إضافي كل شهر");
    const arabic = notice("ar", { locking: 1 });
    expect(arabic.subject).toBe("ادفع المدة الجاية في أورفيسترا");
    expect(arabic.text).toContain("Test Owner");
    expect(arabic.text).toContain("مساحة عمل إضافية (Second shop)");
    expect(arabic.text).toContain("مفيش حاجة هتتحذف");
  });

  it("reminds of a plan chosen and not paid for: what it is, what it comes to, and that it is the only reminder", () => {
    const params = { name: "Test Owner", packageName: "Test starter", period: "month_1", extras: false, total: 34_900, currency: "EGP", link: "http://dashboard.test/l" };
    const mail = (locale: "en" | "ar", extra: object = {}) => renderEmail({ template: "plan_unfinished", to: "owner@example.test", locale, params: { ...params, ...extra } } as unknown as EmailMessage);
    expect(mail("en").text).toMatch(/You chose Test starter for 1 month and haven't paid yet\. It comes to .*349/);
    expect(mail("en", { extras: true }).text).toContain("with what you added to it");
    expect(mail("en").text).toContain("the only reminder");
    expect(mail("ar").subject).toBe("كمّل باقتك في أورفيسترا");
    expect(mail("ar", { extras: true }).text).toContain("ومعاها اللي ضفته");
  });

  it("renders every billing email in both languages, with the amount and the test label", () => {
    const params = {
      name: "Test Owner",
      packageName: "Test starter",
      period: "month_3",
      amount: 34_900,
      currency: "EGP",
      receiptNumber: "2026-000001",
      startsOn: "2026-01-05T09:00:00.000Z",
      endsOn: "2026-04-05T09:00:00.000Z",
      reason: "renewal_unpaid",
      test: true,
      link: "http://dashboard.test/l",
    };
    const templates = ["subscription_started", "plan_given", "payment_received", "subscription_ending", "subscription_canceled", "refund_requested", "refund_refunded", "refund_refused"] as const;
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
    expect(renderEmail({ template: "subscription_canceled", to: "o@example.test", locale: "en", params } as unknown as EmailMessage).text).toContain("the next period wasn't paid before this one ended");
  });
});

// First: sets TRUST_PROXY and LOG_LEVEL before the app's config is read.
import { savedEnv } from "./customer-auth.env";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const PASSWORD = "test-password-123";
const signup = (overrides: Record<string, string> = {}) => ({
  name: "Test Owner",
  email: "Owner-1@Example.test",
  password: PASSWORD,
  businessName: "Test Business 1",
  locale: "en",
  ...overrides,
});
const tokenOf = (link: string) => link.split("#token=")[1]!;

/** docs/features/customer-accounts/sign-up-and-sign-in.md */
describe("Customer sign-up and sign-in (integration)", () => {
  let t: TestApp;
  const logs: string[] = [];
  let writeSpy: jest.SpyInstance;

  beforeAll(async () => {
    writeSpy = jest.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      logs.push(String(chunk));
      return true;
    });
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("customer_signup", true);
    logs.length = 0;
  });
  afterAll(async () => {
    await t.app.close();
    writeSpy.mockRestore();
    process.env.TRUST_PROXY = savedEnv.TRUST_PROXY;
    process.env.LOG_LEVEL = savedEnv.LOG_LEVEL;
  });

  /** Signs up and returns the verification link's token. */
  async function register(overrides: Record<string, string> = {}, ip = "198.51.100.1") {
    const browser = await newBrowser(t);
    await browser.post("/v1/auth/register", signup(overrides)).set("X-Forwarded-For", ip).expect(204);
    const verify = (await t.emails()).filter((email) => email.template === "verify_email").at(-1);
    return verify ? tokenOf((verify.params as { link: string }).link) : undefined;
  }

  /** A verified user, signed in. */
  async function verifiedUser(overrides: Record<string, string> = {}) {
    const token = await register(overrides);
    const browser = await newBrowser(t);
    const res = await browser.post("/v1/auth/email-verification", { token }).expect(200);
    browser.keepCustomerSession(res);
    return { browser, workspaceId: res.body.data.workspaceId as string };
  }

  describe("sign-up", () => {
    it("stores a pending sign-up and emails a link with the token in the fragment; no user yet", async () => {
      const token = await register();
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const [email] = await t.emails();
      expect(email).toMatchObject({ template: "verify_email", to: "owner-1@example.test", locale: "en" });
      expect((email!.params as { link: string }).link).toBe(`http://dashboard.test/verify-email#token=${token}`);

      const pending = await t.prisma.pendingSignup.findMany();
      expect(pending).toHaveLength(1);
      expect(pending[0]).toMatchObject({ email: "owner-1@example.test", businessName: "Test Business 1" });
      expect(pending[0]!.tokenHash).not.toBe(token);
      expect(await t.prisma.user.count()).toBe(0);
    });

    it("keeps the person's own mobile when they give one, private to them and to staff, and refuses what is not one", async () => {
      const { browser } = await verifiedUser({ phone: "010 1234 5678" });
      expect((await browser.get("/v1/auth/me").expect(200)).body.data.user.phone).toBe("+201012345678");
      expect(await t.prisma.businessDetails.count()).toBe(0);
      const { browser: without } = await verifiedUser({ email: "owner-2@example.test" });
      expect((await without.get("/v1/auth/me").expect(200)).body.data.user.phone).toBeNull();
      for (const email of ["owner-1@example.test", "owner-3@example.test"]) {
        const refused = await (await newBrowser(t)).post("/v1/auth/register", signup({ email, phone: "12345" })).expect(400);
        expect(refused.body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "phone", rule: "invalid" }] });
      }
    });

    it("opening the link creates the user, account, workspace and admin membership, and signs in", async () => {
      const { browser, workspaceId } = await verifiedUser();
      const me = (await browser.get("/v1/auth/me").expect(200)).body.data;
      expect(me.user).toMatchObject({ email: "owner-1@example.test", name: "Test Owner", locale: "en" });
      expect(me.accounts).toEqual([expect.objectContaining({ role: "owner", ownerName: null })]);
      expect(me.workspaces).toEqual([{ id: workspaceId, accountId: me.accounts[0].id, name: "Test Business 1", locked: false }]);

      const account = await t.prisma.account.findFirstOrThrow();
      expect(account.activatedAt?.toISOString()).toBe(t.clock.now().toISOString());
      expect(await t.prisma.pendingSignup.count()).toBe(0);
    });

    it("keeps a plan chosen on the landing with the sign-up, and the link answers it with the new account", async () => {
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/register", { ...signup(), plan: { packageKey: "starter", period: "month_3" } }).expect(204);
      expect(await t.prisma.pendingSignup.findFirst()).toMatchObject({ planPackageKey: "starter", planPeriod: "month_3" });
      const verify = (await t.emails()).find((email) => email.template === "verify_email")!;
      const res = await browser.post("/v1/auth/email-verification", { token: tokenOf((verify.params as { link: string }).link) }).expect(200);
      const account = await t.prisma.account.findFirstOrThrow();
      expect(res.body.data).toEqual({ workspaceId: expect.any(String), accountId: account.id, plan: { packageKey: "starter", period: "month_3", workspaces: 0, websites: 0, creditBlocks: 0 } });

      // Without one, the answer says so; a plan that is not a key and a period is refused.
      const other = await newBrowser(t);
      await other.post("/v1/auth/register", signup({ email: "owner-2@example.test" })).expect(204);
      const second = (await t.emails()).filter((email) => email.template === "verify_email").at(-1)!;
      expect((await other.post("/v1/auth/email-verification", { token: tokenOf((second.params as { link: string }).link) }).expect(200)).body.data.plan).toBeNull();
      for (const plan of [{ packageKey: "Not A Key", period: "month_1" }, { packageKey: "starter", period: "month_2" }, { packageKey: "starter" }]) {
        expect((await other.post("/v1/auth/register", { ...signup({ email: "owner-3@example.test" }), plan }).expect(400)).body.errorCode).toBe("validation_failed");
      }
    });

    it("keeps the extras chosen with the plan the same way, and refuses a number past the bound, a word or a price", async () => {
      const browser = await newBrowser(t);
      const plan = { packageKey: "starter", period: "month_1", workspaces: 2, websites: 1, creditBlocks: 3 };
      for (const tampered of [{ ...plan, workspaces: 51 }, { ...plan, websites: -1 }, { ...plan, creditBlocks: "3; drop" }, { ...plan, total: 1 }]) {
        expect((await browser.post("/v1/auth/register", { ...signup(), plan: tampered }).expect(400)).body.errorCode).toBe("validation_failed");
      }
      await browser.post("/v1/auth/register", { ...signup(), plan }).expect(204);
      const verify = (await t.emails()).find((email) => email.template === "verify_email")!;
      expect((await browser.post("/v1/auth/email-verification", { token: tokenOf((verify.params as { link: string }).link) }).expect(200)).body.data.plan).toEqual(plan);
    });

    it("refuses a used, expired or unknown link the same way", async () => {
      const token = await register();
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/email-verification", { token }).expect(200);
      expect((await browser.post("/v1/auth/email-verification", { token }).expect(400)).body.errorCode).toBe("token_invalid");
      expect((await browser.post("/v1/auth/email-verification", { token: "x".repeat(43) }).expect(400)).body.errorCode).toBe("token_invalid");

      const late = await register({ email: "owner-2@example.test" });
      t.clock.advance(24 * 60 * 60 * 1000 + 1);
      expect((await browser.post("/v1/auth/email-verification", { token: late }).expect(400)).body.errorCode).toBe("token_invalid");
    });

    it("answers a taken email like a new one, stores nothing, and tells the owner", async () => {
      await verifiedUser();
      const before = (await t.emails()).length;
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/register", signup({ password: "another-password-1" })).expect(204);
      expect(await t.prisma.pendingSignup.count()).toBe(0);
      const sent = (await t.emails()).slice(before);
      expect(sent).toEqual([expect.objectContaining({ template: "signup_attempt_existing", to: "owner-1@example.test" })]);
    });

    it("the owner's own password wins when a stranger signed up with their email first", async () => {
      await register({ password: "stranger-password-1" });
      const ownerToken = await register({ password: "owner-password-123" });
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/email-verification", { token: ownerToken }).expect(200);

      expect(await t.prisma.pendingSignup.count()).toBe(0);
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "stranger-password-1")).body.errorCode).toBe("invalid_credentials");
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "owner-password-123")).status).toBe(204);
    });

    it("sends a new link on request; the old one stops working", async () => {
      const first = await register();
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/email-verification/resend", { email: "OWNER-1@example.test" }).expect(204);
      const links = (await t.emails()).filter((email) => email.template === "verify_email");
      expect(links).toHaveLength(2);
      const second = tokenOf((links[1]!.params as { link: string }).link);
      expect(second).not.toBe(first);
      expect((await browser.post("/v1/auth/email-verification", { token: first }).expect(400)).body.errorCode).toBe("token_invalid");
      await browser.post("/v1/auth/email-verification", { token: second }).expect(200);
    });

    it("answers a resend for an unknown email the same, sending nothing; at most 3 links an hour", async () => {
      const browser = await newBrowser(t);
      await browser.post("/v1/auth/email-verification/resend", { email: "nobody@example.test" }).expect(204);
      expect(await t.emails()).toHaveLength(0);

      await register();
      for (let i = 0; i < 4; i += 1) await browser.post("/v1/auth/email-verification/resend", { email: "owner-1@example.test" }).expect(204);
      expect((await t.emails()).filter((email) => email.template === "verify_email")).toHaveLength(3);
    });

    it("is closed with the flag off; sign-in keeps working", async () => {
      const token = await register();
      await verifiedUser({ email: "owner-2@example.test" });
      await t.setFlag("customer_signup", false);

      const browser = await newBrowser(t);
      expect((await browser.post("/v1/auth/register", signup({ email: "owner-3@example.test" })).expect(403)).body.errorCode).toBe("signup_closed");
      expect((await browser.post("/v1/auth/email-verification", { token }).expect(403)).body.errorCode).toBe("signup_closed");
      expect((await browser.signInCustomer("owner-2@example.test")).status).toBe(204);
    });

    it("is open from Egypt only, by Cloudflare's country, and keeps nothing of it", async () => {
      const browser = await newBrowser(t);
      for (const country of ["US", "XX"]) {
        const refused = await browser.post("/v1/auth/register", signup({ email: "owner-4@example.test" })).set("cf-ipcountry", country).expect(403);
        expect(refused.body.errorCode).toBe("signup_country_not_allowed");
      }
      expect(await t.prisma.pendingSignup.count()).toBe(0);
      expect(await t.emails()).toHaveLength(0);

      await browser.post("/v1/auth/register", signup({ email: "owner-4@example.test" })).set("cf-ipcountry", "EG").expect(204);
      expect(await t.prisma.pendingSignup.count()).toBe(1);
    });

    it("validates the fields", async () => {
      const browser = await newBrowser(t);
      const res = await browser.post("/v1/auth/register", signup({ email: "not-an-email", password: "short" })).expect(400);
      expect(res.body.errorCode).toBe("validation_failed");
      expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual(["email", "password"]);
    });
  });

  describe("sign-in", () => {
    it("signs in with any case of the email and sets an HttpOnly cookie on the API host", async () => {
      await verifiedUser();
      const browser = await newBrowser(t);
      const res = await browser.signInCustomer(" OWNER-1@example.test ");
      expect(res.status).toBe(204);
      const cookie = ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith("orvistra_customer_session="));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).not.toMatch(/Domain=/i);
      await browser.get("/v1/auth/me").expect(200);
    });

    it("answers a wrong email and a wrong password the same", async () => {
      await verifiedUser();
      const wrongPassword = await (await newBrowser(t)).signInCustomer("owner-1@example.test", "wrong-password-1");
      const wrongEmail = await (await newBrowser(t)).signInCustomer("nobody@example.test", PASSWORD);
      expect([wrongPassword.status, wrongPassword.body.errorCode]).toEqual([401, "invalid_credentials"]);
      expect([wrongEmail.status, wrongEmail.body.errorCode]).toEqual([401, "invalid_credentials"]);
    });

    it("says email_not_verified only to someone with the pending sign-up's password", async () => {
      await register();
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", PASSWORD)).body.errorCode).toBe("email_not_verified");
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "wrong-password-1")).body.errorCode).toBe("invalid_credentials");
    });

    it("delays sign-in after 5 failures, even with the right password, then lets it through", async () => {
      await verifiedUser();
      for (let i = 0; i < 5; i += 1) await (await newBrowser(t)).signInCustomer("owner-1@example.test", "wrong-password-1");
      const delayed = await (await newBrowser(t)).signInCustomer("owner-1@example.test");
      expect([delayed.status, delayed.body.errorCode]).toEqual([429, "sign_in_delayed"]);
      expect(delayed.headers["retry-after"]).toBe("1");
      expect(delayed.body.details).toEqual([{ field: "retryAfter", rule: "1" }]);

      t.clock.advance(1_000);
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test")).status).toBe(204);
    });

    it("blocks one IP for that email after 10 failures, emails the owner once, and leaves other IPs alone", async () => {
      await verifiedUser();
      for (let i = 0; i < 10; i += 1) {
        await (await newBrowser(t)).post("/v1/auth/login", { email: "owner-1@example.test", password: "wrong-password-1" }).set("X-Forwarded-For", "203.0.113.7");
        if (i < 9) t.clock.advance(60_000); // past the growing delay (at most 16 s here)
      }
      // Past the email-wide delay after 10 failures (32 s), inside the 15-minute block.
      t.clock.advance(60_000);

      const blocked = await (await newBrowser(t)).post("/v1/auth/login", { email: "owner-1@example.test", password: PASSWORD }).set("X-Forwarded-For", "203.0.113.7");
      expect(blocked.body.errorCode).toBe("sign_in_delayed");
      const other = await (await newBrowser(t)).post("/v1/auth/login", { email: "owner-1@example.test", password: PASSWORD }).set("X-Forwarded-For", "203.0.113.8");
      expect(other.status).toBe(204);
      expect((await t.emails()).filter((email) => email.template === "sign_in_blocked")).toHaveLength(1);
    });

    it("activates a staff-verified account at its first sign-in", async () => {
      await register();
      const pending = await t.prisma.pendingSignup.findFirstOrThrow();
      await t.createStaff({ username: "test-admin-1", role: "admin" });
      const admin = await newBrowser(t);
      await admin.signIn("test-admin-1");
      await admin.post(`/v1/admin/pending-signups/${pending.id}/verify`).expect(201);
      expect((await t.prisma.account.findFirstOrThrow()).activatedAt).toBeNull();

      t.clock.advance(60_000);
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test")).status).toBe(204);
      expect((await t.prisma.account.findFirstOrThrow()).activatedAt?.toISOString()).toBe(t.clock.now().toISOString());
    });

    it("signs out one session, or every session", async () => {
      const { browser } = await verifiedUser();
      const other = await newBrowser(t);
      await other.signInCustomer("owner-1@example.test");

      const out = await browser.post("/v1/auth/logout").expect(204);
      browser.keepCustomerSession(out);
      await browser.get("/v1/auth/me").expect(401);
      await other.get("/v1/auth/me").expect(200);

      const third = await newBrowser(t);
      await third.signInCustomer("owner-1@example.test");
      await third.post("/v1/auth/logout-all").expect(204);
      await other.get("/v1/auth/me").expect(401);
    });

    it("needs a session for /v1/auth/me", async () => {
      expect((await t.http().get("/v1/auth/me").expect(401)).body.errorCode).toBe("unauthorized");
    });

    it("confirms the password for a later destructive action", async () => {
      const { browser } = await verifiedUser();
      expect((await browser.post("/v1/auth/password-confirmation", { password: "wrong-password-1" }).expect(401)).body.errorCode).toBe("invalid_credentials");
      await browser.post("/v1/auth/password-confirmation", { password: PASSWORD }).expect(204);
    });
  });

  describe("password reset", () => {
    it("emails a link, sets the new password, ends every session and says so", async () => {
      const { browser } = await verifiedUser();
      const anon = await newBrowser(t);
      await anon.post("/v1/auth/password-reset", { email: "nobody@example.test" }).expect(204);
      await anon.post("/v1/auth/password-reset", { email: "Owner-1@example.test" }).expect(204);
      const reset = (await t.emails()).find((email) => email.template === "password_reset");
      expect(reset).toBeDefined();
      const token = tokenOf((reset!.params as { link: string }).link);

      await anon.post("/v1/auth/password-reset/confirm", { token, password: "new-password-123" }).expect(204);
      await browser.get("/v1/auth/me").expect(401);
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", PASSWORD)).body.errorCode).toBe("invalid_credentials");
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "new-password-123")).status).toBe(204);
      expect((await t.emails()).some((email) => email.template === "password_changed")).toBe(true);
      expect((await anon.post("/v1/auth/password-reset/confirm", { token, password: "new-password-456" }).expect(400)).body.errorCode).toBe("token_invalid");
    });

    it("carries a plan chosen on the landing in the link, and refuses what is not a choice", async () => {
      await verifiedUser();
      const anon = await newBrowser(t);
      await anon.post("/v1/auth/password-reset", { email: "owner-1@example.test", plan: { packageKey: "starter", period: "month_1", workspaces: 2, websites: 0, creditBlocks: 1 } }).expect(204);
      const { link } = (await t.emails()).find((email) => email.template === "password_reset")!.params as { link: string };
      expect(link).toContain("/reset-password?plan=starter&period=month_1&workspaces=2&blocks=1#token=");
      for (const plan of [{ packageKey: "Not A Key", period: "month_1" }, { packageKey: "starter", period: "month_1", total: 1 }]) await anon.post("/v1/auth/password-reset", { email: "owner-1@example.test", plan }).expect(400);
    });

    it("ends a sign-in delay for that email", async () => {
      await verifiedUser();
      for (let i = 0; i < 6; i += 1) await (await newBrowser(t)).signInCustomer("owner-1@example.test", "wrong-password-1");
      const anon = await newBrowser(t);
      await anon.post("/v1/auth/password-reset", { email: "owner-1@example.test" }).expect(204);
      const token = tokenOf(((await t.emails()).find((email) => email.template === "password_reset")!.params as { link: string }).link);
      await anon.post("/v1/auth/password-reset/confirm", { token, password: "new-password-123" }).expect(204);
      expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "new-password-123")).status).toBe(204);
    });

    it("refuses a link after an hour", async () => {
      await verifiedUser();
      const anon = await newBrowser(t);
      await anon.post("/v1/auth/password-reset", { email: "owner-1@example.test" }).expect(204);
      const token = tokenOf(((await t.emails()).find((email) => email.template === "password_reset")!.params as { link: string }).link);
      t.clock.advance(60 * 60 * 1000 + 1);
      expect((await anon.post("/v1/auth/password-reset/confirm", { token, password: "new-password-123" }).expect(400)).body.errorCode).toBe("token_invalid");
    });
  });

  describe("profile", () => {
    it("saves the name and language", async () => {
      const { browser } = await verifiedUser();
      const res = await browser.patch("/v1/me", { name: "Test Owner 2", locale: "ar" }).expect(200);
      expect(res.body.data).toMatchObject({ name: "Test Owner 2", locale: "ar" });
      expect((await browser.patch("/v1/me", { phone: "+20 101 234 5678" }).expect(200)).body.data).toMatchObject({ name: "Test Owner 2", phone: "+201012345678" });
      // Another change leaves it; an empty one takes it away.
      expect((await browser.patch("/v1/me", { locale: "en" }).expect(200)).body.data.phone).toBe("+201012345678");
      await browser.patch("/v1/me", { phone: "02 2345 6789" }).expect(400);
      expect((await browser.patch("/v1/me", { phone: "" }).expect(200)).body.data.phone).toBeNull();
    });

    it("changes the password with the current one, ending only the other sessions", async () => {
      const { browser } = await verifiedUser();
      const other = await newBrowser(t);
      await other.signInCustomer("owner-1@example.test");

      expect((await browser.post("/v1/me/password", { currentPassword: "wrong-password-1", newPassword: "new-password-123" }).expect(401)).body.errorCode).toBe(
        "invalid_credentials",
      );
      await browser.post("/v1/me/password", { currentPassword: PASSWORD, newPassword: "new-password-123" }).expect(204);
      await browser.get("/v1/auth/me").expect(200);
      await other.get("/v1/auth/me").expect(401);
      expect((await t.emails()).some((email) => email.template === "password_changed")).toBe(true);
    });

    it("changes the email through a link to the new address, and tells the old one", async () => {
      const { browser } = await verifiedUser();
      expect((await browser.post("/v1/me/email", { newEmail: "new-owner@example.test", password: "wrong-password-1" }).expect(401)).body.errorCode).toBe("invalid_credentials");
      await browser.post("/v1/me/email", { newEmail: "New-Owner@example.test", password: PASSWORD }).expect(204);
      const link = (await t.emails()).find((email) => email.template === "confirm_email_change");
      expect(link?.to).toBe("new-owner@example.test");

      await (await newBrowser(t)).post("/v1/me/email/confirm", { token: tokenOf((link!.params as { link: string }).link) }).expect(204);
      expect((await browser.get("/v1/auth/me").expect(200)).body.data.user.email).toBe("new-owner@example.test");
      expect((await t.emails()).find((email) => email.template === "email_changed")?.to).toBe("owner-1@example.test");
    });

    it("sends a notice, not a link, to an address that already has a user", async () => {
      await verifiedUser({ email: "taken@example.test" });
      const { browser } = await verifiedUser();
      await browser.post("/v1/me/email", { newEmail: "taken@example.test", password: PASSWORD }).expect(204);
      const sent = await t.emails();
      expect(sent.some((email) => email.template === "confirm_email_change")).toBe(false);
      expect(sent.find((email) => email.template === "email_change_existing")?.to).toBe("taken@example.test");
    });

    it("refuses the link when the address became another user's meanwhile", async () => {
      const { browser } = await verifiedUser();
      await browser.post("/v1/me/email", { newEmail: "new-owner@example.test", password: PASSWORD }).expect(204);
      const token = tokenOf(((await t.emails()).find((email) => email.template === "confirm_email_change")!.params as { link: string }).link);
      await verifiedUser({ email: "new-owner@example.test" });
      expect((await (await newBrowser(t)).post("/v1/me/email/confirm", { token }).expect(409)).body.errorCode).toBe("email_taken");
    });
  });

  describe("isolation from staff", () => {
    it("knows only its own cookie, both ways", async () => {
      const { browser } = await verifiedUser();
      await t.createStaff({ username: "test-admin-1", role: "admin" });
      await browser.signIn("test-admin-1");
      // The same browser holds both cookies; each guard reads only its own.
      await browser.get("/v1/auth/me").expect(200);
      await browser.get("/v1/admin/auth/staff/me").expect(200);

      const staffOnly = await newBrowser(t);
      await staffOnly.signIn("test-admin-1");
      await staffOnly.get("/v1/auth/me").expect(401);
      const customerOnly = await newBrowser(t);
      await customerOnly.signInCustomer("owner-1@example.test");
      await customerOnly.get("/v1/admin/auth/staff/me").expect(401);
    });

    it("accepts customer routes only from the dashboard's origin", async () => {
      const { browser } = await verifiedUser();
      await browser.get("/v1/auth/me").set("Origin", "http://dashboard.test").expect(200);
      expect((await browser.get("/v1/auth/me").set("Origin", "http://admin.test").expect(403)).body.errorCode).toBe("forbidden");
      await t.http().get("/v1/csrf").set("Origin", "http://admin.test").expect(204);
    });
  });

  it("never logs an email address, a name, a password or a token", async () => {
    const token = await register({ phone: "01012345678" });
    const browser = await newBrowser(t);
    await browser.post("/v1/auth/email-verification", { token }).expect(200);
    await (await newBrowser(t)).signInCustomer("owner-1@example.test", "wrong-password-1");
    await (await newBrowser(t)).post("/v1/auth/password-reset", { email: "owner-1@example.test" }).expect(204);

    const output = logs.join("");
    expect(output).toContain("auth.email_verified");
    expect(output).toContain("auth.login_failed");
    for (const secret of ["owner-1@example.test", "Owner-1@Example.test", "Test Owner", "1012345678", PASSWORD, "wrong-password-1", token!]) {
      expect(output).not.toContain(secret);
    }
  });
});

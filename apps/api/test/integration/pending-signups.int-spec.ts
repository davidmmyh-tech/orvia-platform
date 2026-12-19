import { createTestApp, newBrowser, type TestApp } from "./helpers";

/** Staff verify a sign-up by hand (docs/features/customer-accounts/sign-up-and-sign-in.md). */
describe("Pending sign-ups, verified by staff (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setFlag("customer_signup", true);
  });
  afterAll(() => t.app.close());

  const register = async (email: string, password = "test-password-123") => {
    const browser = await newBrowser(t);
    await browser
      .post("/v1/auth/register", { name: "Test Owner", email, password, businessName: "Test Business 1", country: "EG", locale: "ar" })
      .expect(204);
  };

  const staff = async (role: "admin" | "editor") => {
    await t.createStaff({ username: `test-${role}-1`, role });
    const browser = await newBrowser(t);
    await browser.signIn(`test-${role}-1`);
    return browser;
  };

  it("lists the live pending sign-ups for one exact email, newest first, without secrets", async () => {
    await register("owner-1@example.test", "first-password-1");
    t.clock.advance(1_000);
    await register("owner-1@example.test", "second-password-1");
    await register("owner-2@example.test");
    const admin = await staff("admin");

    const res = await admin.get("/v1/admin/pending-signups?email=OWNER-1@example.test").expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toEqual({
      id: expect.any(String),
      email: "owner-1@example.test",
      name: "Test Owner",
      businessName: "Test Business 1",
      billingCountry: "EG",
      locale: "ar",
      createdAt: t.clock.now().toISOString(),
      expiresAt: expect.any(String),
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|token/i);

    await admin.get("/v1/admin/pending-signups?email=owner").expect(400);
  });

  it("creates the user, account and workspace, signs nobody in, and records an audit event", async () => {
    await register("owner-1@example.test", "chosen-password-1");
    await register("owner-1@example.test", "other-password-1");
    const [chosen] = await t.prisma.pendingSignup.findMany({ orderBy: { createdAt: "asc" } });
    const admin = await staff("admin");

    const res = await admin.post(`/v1/admin/pending-signups/${chosen!.id}/verify`).expect(201);
    const { userId, accountId, workspaceId } = res.body.data;
    expect(res.headers["set-cookie"]?.toString() ?? "").not.toContain("orvistra_customer_session");
    expect(await t.prisma.pendingSignup.count()).toBe(0);
    expect(await t.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).toMatchObject({ accountId, name: "Test Business 1" });
    expect(await t.prisma.accountMember.findFirstOrThrow({ where: { userId } })).toMatchObject({ accountId, role: "owner" });

    const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "user.email_verified_by_staff" } });
    const actor = await t.prisma.staffUser.findUniqueOrThrow({ where: { username: "test-admin-1" } });
    expect(event).toMatchObject({ actorType: "staff", actorId: actor.id, targetType: "user", targetId: userId, after: { pendingSignupId: chosen!.id, accountId, workspaceId } });
    expect(JSON.stringify(event)).not.toContain("owner-1@example.test");

    // The person signs in with the password of the attempt staff verified.
    expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "other-password-1")).body.errorCode).toBe("invalid_credentials");
    expect((await (await newBrowser(t)).signInCustomer("owner-1@example.test", "chosen-password-1")).status).toBe(204);
  });

  it("answers not_found for a sign-up already verified, expired or unknown", async () => {
    await register("owner-1@example.test");
    const pending = await t.prisma.pendingSignup.findFirstOrThrow();
    const admin = await staff("admin");
    await admin.post(`/v1/admin/pending-signups/${pending.id}/verify`).expect(201);
    expect((await admin.post(`/v1/admin/pending-signups/${pending.id}/verify`).expect(404)).body.errorCode).toBe("not_found");

    await register("owner-2@example.test");
    const late = await t.prisma.pendingSignup.findFirstOrThrow();
    t.clock.advance(24 * 60 * 60 * 1000 + 1);
    await admin.post(`/v1/admin/pending-signups/${late.id}/verify`).expect(404);
    await admin.post("/v1/admin/pending-signups/3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f/verify").expect(404);
  });

  it("is for staff admins only", async () => {
    await register("owner-1@example.test");
    const pending = await t.prisma.pendingSignup.findFirstOrThrow();
    const editor = await staff("editor");
    await editor.get("/v1/admin/pending-signups?email=owner-1@example.test").expect(403);
    await editor.post(`/v1/admin/pending-signups/${pending.id}/verify`).expect(403);
    await t.http().get("/v1/admin/pending-signups?email=owner-1@example.test").expect(401);
    expect(await t.prisma.user.count()).toBe(0);
  });
});

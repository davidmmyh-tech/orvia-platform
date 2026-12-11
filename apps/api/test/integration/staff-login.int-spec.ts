import { SESSION_MAX_MS } from "../../src/modules/admin/auth/auth.module";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

describe("Staff login (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  it("signs in with any case, sets an HttpOnly session cookie, and knows who you are", async () => {
    await t.createStaff({ username: "test-editor-1" });
    const browser = await newBrowser(t);

    const res = await browser.signIn("Test-Editor-1");
    expect(res.status).toBe(204);
    const cookie = [res.headers["set-cookie"]].flat().find((c) => c?.startsWith("orvia_staff_session="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const me = await browser.get("/v1/admin/auth/staff/me").expect(200);
    expect(me.body.data).toMatchObject({ username: "test-editor-1", role: "editor" });
    expect(me.body.data).not.toHaveProperty("passwordHash");

    const staff = await t.prisma.staffUser.findUniqueOrThrow({ where: { username: "test-editor-1" } });
    expect(staff.lastLoginAt?.toISOString()).toBe("2026-01-05T09:00:00.000Z");
  });

  it("gives the same error for an unknown username, a wrong password and a disabled account", async () => {
    await t.createStaff({ username: "test-editor-1" });
    await t.createStaff({ username: "test-disabled-1", active: false });
    const browser = await newBrowser(t);

    for (const [username, password] of [
      ["nobody-here", "test-password-123"],
      ["test-editor-1", "wrong-password-123"],
      ["test-disabled-1", "test-password-123"],
    ] as const) {
      const res = await browser.signIn(username, password);
      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe("invalid_credentials");
    }
    expect(browser.sessionCookie()).toBeUndefined();
  });

  it("refuses a sign-in without the CSRF header", async () => {
    await t.createStaff({ username: "test-editor-1" });
    const res = await t.http().post("/v1/admin/auth/staff/login").send({ username: "test-editor-1", password: "test-password-123" });
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe("csrf_invalid");
  });

  it("refuses staff routes without a session (default deny)", async () => {
    const res = await t.http().get("/v1/admin/auth/staff/me").expect(401);
    expect(res.body.errorCode).toBe("unauthorized");
  });

  it("signs out everywhere: the old cookie stops working", async () => {
    await t.createStaff({ username: "test-editor-1" });
    const browser = await newBrowser(t);
    await browser.signIn("test-editor-1");

    await browser.post("/v1/admin/auth/staff/logout").expect(204);
    await browser.get("/v1/admin/auth/staff/me").expect(401);
  });

  it("ends a session 7 days after sign-in, however active", async () => {
    await t.createStaff({ username: "test-editor-1" });
    const browser = await newBrowser(t);
    await browser.signIn("test-editor-1");

    t.clock.advance(SESSION_MAX_MS - 60_000);
    await browser.get("/v1/admin/auth/staff/me").expect(200);
    t.clock.advance(120_000);
    await browser.get("/v1/admin/auth/staff/me").expect(401);
  });

  it("rate limits sign-in to 10 attempts per IP per 15 minutes", async () => {
    const browser = await newBrowser(t);
    for (let i = 0; i < 10; i += 1) expect((await browser.signIn("nobody-here")).status).toBe(401);
    const blocked = await browser.signIn("nobody-here");
    expect(blocked.status).toBe(429);
    expect(blocked.body.errorCode).toBe("rate_limited");
  });
});

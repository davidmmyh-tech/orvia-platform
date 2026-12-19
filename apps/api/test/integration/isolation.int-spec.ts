import { ADMIN_ORIGIN_FOR_TESTS, createTestApp, newBrowser, type TestApp } from "./helpers";

/** Staff routes live under /v1/admin, take only the staff cookie and only the admin app's origin (plans/01). */
describe("Admin route isolation (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  it("serves staff routes only under /v1/admin", async () => {
    await t.http().get("/v1/staff").expect(404);
    await t.http().get("/v1/auth/staff/me").expect(404);
    await t.http().get("/v1/admin/auth/staff/me").expect(401);
  });

  it("refuses another origin on /v1/admin, even with a valid staff session", async () => {
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    const browser = await newBrowser(t);
    expect((await browser.signIn("test-admin-1")).status).toBe(204);

    await browser.get("/v1/admin/staff").set("Origin", ADMIN_ORIGIN_FOR_TESTS).expect(200);
    const refused = await browser.get("/v1/admin/staff").set("Origin", "http://dashboard.test").expect(403);
    expect(refused.body.errorCode).toBe("forbidden");
  });

  it("does not apply the admin origin rule to public routes", async () => {
    await t.http().get("/v1/csrf").set("Origin", "http://dashboard.test").expect(204);
  });

  it("sets the staff cookie on the API host only, never a shared parent domain", async () => {
    await t.createStaff({ username: "test-editor-1" });
    const res = await (await newBrowser(t)).signIn("test-editor-1");
    expect(res.status).toBe(204);
    const cookies = ([] as string[]).concat(res.headers["set-cookie"] ?? []);
    const session = cookies.find((cookie) => cookie.startsWith("orvistra_staff_session="));
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
    expect(session).not.toMatch(/Domain=/i);
  });

  it("answers CORS for /v1/admin only to the admin origin", async () => {
    const admin = await t.http().options("/v1/admin/staff").set("Origin", ADMIN_ORIGIN_FOR_TESTS).set("Access-Control-Request-Method", "GET");
    expect(admin.headers["access-control-allow-origin"]).toBe(ADMIN_ORIGIN_FOR_TESTS);
    const other = await t.http().options("/v1/admin/staff").set("Origin", "http://dashboard.test").set("Access-Control-Request-Method", "GET");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

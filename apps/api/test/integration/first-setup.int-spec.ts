import { AppConfig } from "../../src/config/app-config";
import type { Env } from "../../src/config/env";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const owner = { username: "Test-Owner", displayName: "Test Owner", password: "owner-password-123" };
const SETUP_TOKEN = "test-setup-token-0123456789-abcdefghij";

/** Runs the app as a server (not local), with or without SETUP_TOKEN. */
function asServer(t: TestApp, setupToken?: string) {
  const config = t.app.get(AppConfig);
  const real = config.get.bind(config);
  jest.spyOn(config, "get").mockImplementation(((key: keyof Env) => {
    if (key === "APP_ENV") return "production";
    if (key === "SETUP_TOKEN") return setupToken;
    return real(key);
  }) as AppConfig["get"]);
}

describe("First-time setup (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  it("is open on an empty local install, without a token", async () => {
    const res = await (await newBrowser(t)).get("/v1/admin/auth/setup").expect(200);
    expect(res.body).toEqual({ data: { status: "open", tokenRequired: false } });
  });

  it("creates the first admin, signs them in, and then closes for good", async () => {
    const browser = await newBrowser(t);

    const res = await browser.post("/v1/admin/auth/setup", owner).expect(201);
    expect(res.body.data).toMatchObject({ username: "test-owner", displayName: "Test Owner", role: "admin" });
    expect(res.body.data).not.toHaveProperty("passwordHash");
    expect([res.headers["set-cookie"]].flat().find((c) => c?.startsWith("orvia_staff_session="))).toMatch(/HttpOnly/i);

    browser.keepSession(res);
    const me = await browser.get("/v1/admin/auth/staff/me").expect(200);
    expect(me.body.data).toMatchObject({ username: "test-owner", role: "admin" });

    // The password they chose works for a normal sign-in.
    expect((await (await newBrowser(t)).signIn("test-owner", owner.password)).status).toBe(204);

    expect((await browser.get("/v1/admin/auth/setup").expect(200)).body.data.status).toBe("done");
    const again = await (await newBrowser(t)).post("/v1/admin/auth/setup", { ...owner, username: "intruder" }).expect(409);
    expect(again.body.errorCode).toBe("setup_done");
    expect(await t.prisma.staffUser.count()).toBe(1);
  });

  it("is done as soon as any staff account exists", async () => {
    await t.createStaff({ username: "test-editor-1" });
    const browser = await newBrowser(t);
    expect((await browser.get("/v1/admin/auth/setup").expect(200)).body.data.status).toBe("done");
    expect((await browser.post("/v1/admin/auth/setup", owner).expect(409)).body.errorCode).toBe("setup_done");
  });

  it("creates only one admin when two setups race", async () => {
    const [a, b] = await Promise.all([newBrowser(t), newBrowser(t)]);
    const results = await Promise.all([
      a.post("/v1/admin/auth/setup", { ...owner, username: "test-owner-a" }),
      b.post("/v1/admin/auth/setup", { ...owner, username: "test-owner-b" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await t.prisma.staffUser.count()).toBe(1);
  });

  it("validates the account like any staff account", async () => {
    const res = await (await newBrowser(t)).post("/v1/admin/auth/setup", { ...owner, username: "no spaces", password: "short" }).expect(400);
    expect(res.body.errorCode).toBe("validation_failed");
    expect(res.body.details).toEqual(
      expect.arrayContaining([
        { field: "username", rule: "matches" },
        { field: "password", rule: "minLength" },
      ]),
    );
    expect(await t.prisma.staffUser.count()).toBe(0);
  });

  it("refuses a setup without the CSRF header", async () => {
    const res = await t.http().post("/v1/admin/auth/setup").send(owner).expect(403);
    expect(res.body.errorCode).toBe("csrf_invalid");
  });

  describe("on a server", () => {
    it("is closed without SETUP_TOKEN", async () => {
      asServer(t);
      const browser = await newBrowser(t);
      expect((await browser.get("/v1/admin/auth/setup").expect(200)).body).toEqual({ data: { status: "closed", tokenRequired: true } });
      const res = await browser.post("/v1/admin/auth/setup", { ...owner, setupToken: SETUP_TOKEN }).expect(403);
      expect(res.body.errorCode).toBe("setup_closed");
      expect(await t.prisma.staffUser.count()).toBe(0);
    });

    it("needs the right token", async () => {
      asServer(t, SETUP_TOKEN);
      const browser = await newBrowser(t);
      expect((await browser.get("/v1/admin/auth/setup").expect(200)).body).toEqual({ data: { status: "open", tokenRequired: true } });

      for (const setupToken of [undefined, "wrong-token"]) {
        const res = await browser.post("/v1/admin/auth/setup", { ...owner, setupToken }).expect(403);
        expect(res.body.errorCode).toBe("setup_token_invalid");
        expect(JSON.stringify(res.body)).not.toContain(SETUP_TOKEN);
      }
      expect(await t.prisma.staffUser.count()).toBe(0);

      await browser.post("/v1/admin/auth/setup", { ...owner, setupToken: SETUP_TOKEN }).expect(201);
      expect(await t.prisma.staffUser.count()).toBe(1);
    });

    it("limits attempts, so the token cannot be guessed", async () => {
      asServer(t, SETUP_TOKEN);
      const browser = await newBrowser(t);
      for (let i = 0; i < 5; i += 1) await browser.post("/v1/admin/auth/setup", { ...owner, setupToken: `guess-${i}` }).expect(403);
      const blocked = await browser.post("/v1/admin/auth/setup", { ...owner, setupToken: SETUP_TOKEN }).expect(429);
      expect(blocked.body.errorCode).toBe("rate_limited");
      expect(await t.prisma.staffUser.count()).toBe(0);
    });
  });
});

import { createTestApp, newBrowser, type TestApp } from "./helpers";

describe("Staff management (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  async function signedInAdmin() {
    const admin = await t.createStaff({ username: "test-admin-1", role: "admin" });
    const browser = await newBrowser(t);
    await browser.signIn("test-admin-1");
    return { admin, browser };
  }

  it("an admin creates an account with a generated password, and the person signs in with it", async () => {
    const { browser } = await signedInAdmin();

    const res = await browser.post("/v1/admin/staff", { username: "Test-Editor-2", displayName: "Test Editor", role: "editor" }).expect(201);
    expect(res.body.data.account).toMatchObject({ username: "test-editor-2", role: "editor", active: true });
    expect(res.body.data.generatedPassword).toHaveLength(16);

    const person = await newBrowser(t);
    expect((await person.signIn("test-editor-2", res.body.data.generatedPassword)).status).toBe(204);
  });

  it("refuses a taken username and a short chosen password", async () => {
    const { browser } = await signedInAdmin();

    const taken = await browser.post("/v1/admin/staff", { username: "test-admin-1", displayName: "Copy", role: "editor" });
    expect(taken.status).toBe(409);
    expect(taken.body.errorCode).toBe("username_taken");

    const short = await browser.post("/v1/admin/staff", { username: "test-editor-3", displayName: "Short", role: "editor", password: "short" });
    expect(short.status).toBe(400);
    expect(short.body.details).toContainEqual({ field: "password", rule: "minLength" });
  });

  it("a password reset by an admin ends the person's sessions; the new password works", async () => {
    const { browser } = await signedInAdmin();
    const editor = await t.createStaff({ username: "test-editor-1" });
    const person = await newBrowser(t);
    await person.signIn("test-editor-1");

    await browser.post(`/v1/admin/staff/${editor.id}/password`, { password: "a-new-password-456" }).expect(200);

    await person.get("/v1/admin/auth/staff/me").expect(401);
    expect((await person.signIn("test-editor-1", "a-new-password-456")).status).toBe(204);
  });

  it("disabling an account ends its sessions and blocks sign-in; enabling restores it", async () => {
    const { browser } = await signedInAdmin();
    const editor = await t.createStaff({ username: "test-editor-1" });
    const person = await newBrowser(t);
    await person.signIn("test-editor-1");

    const disabled = await browser.patch(`/v1/admin/staff/${editor.id}`, { active: false }).expect(200);
    expect(disabled.body.data.active).toBe(false);
    await person.get("/v1/admin/auth/staff/me").expect(401);
    expect((await person.signIn("test-editor-1")).status).toBe(401);

    await browser.patch(`/v1/admin/staff/${editor.id}`, { active: true }).expect(200);
    expect((await person.signIn("test-editor-1")).status).toBe(204);
  });

  it("an admin cannot demote or disable themselves", async () => {
    const { admin, browser } = await signedInAdmin();

    for (const body of [{ role: "editor" }, { active: false }]) {
      const res = await browser.patch(`/v1/admin/staff/${admin.id}`, body);
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe("cannot_change_own_account");
    }
  });

  it("an editor is refused every staff route", async () => {
    const editor = await t.createStaff({ username: "test-editor-1" });
    const browser = await newBrowser(t);
    await browser.signIn("test-editor-1");

    await browser.get("/v1/admin/staff").expect(403);
    await browser.post("/v1/admin/staff", { username: "test-editor-9", displayName: "X", role: "admin" }).expect(403);
    await browser.post(`/v1/admin/staff/${editor.id}/password`, {}).expect(403);
    await browser.patch(`/v1/admin/staff/${editor.id}`, { role: "admin" }).expect(403);
  });

  it("lists accounts without password hashes", async () => {
    const { browser } = await signedInAdmin();
    const res = await browser.get("/v1/admin/staff").expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash/);
  });
});

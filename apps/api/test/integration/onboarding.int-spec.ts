import sharp from "sharp";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const PASSWORD = "test-password-123";
const tokenOf = (link: string) => link.split("#token=")[1]!;
const BUSINESS = { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
const AUDIENCE = { who: "Gift buyers", why: "A gift that lasts", language: "en", dialect: null };
const VOICE = { tones: ["warm", "premium"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: null };
const PRODUCT = { name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", isKey: true };

/** A logo: blue with an orange band on white. */
const logo = () =>
  sharp({ create: { width: 80, height: 80, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } })
    .composite([
      { input: { create: { width: 60, height: 40, channels: 4, background: { r: 30, g: 64, b: 175, alpha: 1 } } }, left: 10, top: 10 },
      { input: { create: { width: 60, height: 15, channels: 4, background: { r: 245, g: 158, b: 11, alpha: 1 } } }, left: 10, top: 55 },
    ])
    .png()
    .toBuffer();

/** docs/features/onboarding.md */
describe("Onboarding (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_signup", "onboarding", "workspace_brief", "brand_assets", "sites"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  async function signUp(email = "owner-1@example.test") {
    const browser = await newBrowser(t);
    await browser.post("/v1/auth/register", { name: "Test Owner", email, password: PASSWORD, businessName: "Test Business 1", locale: "en" }).expect(204);
    const verify = (await t.emails()).filter((e) => e.template === "verify_email" && e.to === email).at(-1)!;
    const res = await browser.post("/v1/auth/email-verification", { token: tokenOf((verify.params as { link: string }).link) }).expect(200);
    browser.keepCustomerSession(res);
    const me = (await browser.get("/v1/auth/me").expect(200)).body.data;
    return { browser, accountId: me.accounts[0].id as string, workspaceId: me.workspaces[0].id as string };
  }
  const onboardingOf = async (browser: Browser) => (await browser.get("/v1/auth/me").expect(200)).body.data.accounts[0].onboarding;

  it("holds a new account to its steps in order, worked out from the data, until the owner finishes", async () => {
    const a = await signUp();
    expect(await onboardingOf(a.browser)).toEqual({
      workspaceId: a.workspaceId,
      steps: [
        { key: "team", done: false },
        { key: "brief", done: false },
        { key: "brand", done: false },
        { key: "store", done: false },
      ],
      next: "team",
    });
    const finish = `/v1/accounts/${a.accountId}/onboarding/finish`;
    expect((await a.browser.post(finish).expect(409)).body.errorCode).toBe("onboarding_incomplete");

    await a.browser.post(`/v1/accounts/${a.accountId}/onboarding/intro`).expect(204);
    expect((await onboardingOf(a.browser)).next).toBe("brief");

    const brief = `/v1/workspaces/${a.workspaceId}/brief`;
    await a.browser.put(`${brief}/business`, BUSINESS).expect(200);
    await a.browser.put(`${brief}/audience`, AUDIENCE).expect(200);
    await a.browser.put(`${brief}/voice`, VOICE).expect(200);
    await a.browser.post(`${brief}/products`, PRODUCT).expect(201);
    expect((await onboardingOf(a.browser)).next).toBe("brand");

    // One click: the main and accent colours from the logo.
    const brand = `/v1/workspaces/${a.workspaceId}/brand`;
    expect((await a.browser.post(`${brand}/colors/from-logo`).expect(409)).body.errorCode).toBe("brand_logo_missing");
    await a.browser.upload(`/v1/workspaces/${a.workspaceId}/files`, { kind: "logo", slot: "main" }, { bytes: await logo(), name: "logo.png" }).expect(201);
    const kit = (await a.browser.post(`${brand}/colors/from-logo`).expect(200)).body.data;
    expect(kit.colors).toHaveLength(2);
    expect(kit.colors).toEqual(expect.arrayContaining([expect.objectContaining({ hex: expect.stringMatching(/^#1E40A/), role: "main" }), expect.objectContaining({ hex: expect.stringMatching(/^#F59E0/), role: "accent" })]));
    // Again changes those colours, never adds more.
    expect((await a.browser.post(`${brand}/colors/from-logo`).expect(200)).body.data.colors).toHaveLength(2);
    expect((await onboardingOf(a.browser)).next).toBe("store");

    await a.browser.put(`/v1/workspaces/${a.workspaceId}/store`, { slug: "test-store-1", languages: ["en"], defaultLanguage: "en" }).expect(200);
    expect(await onboardingOf(a.browser)).toMatchObject({ next: null, steps: [{ done: true }, { done: true }, { done: true }, { done: true }] });

    await a.browser.post(finish).expect(204);
    expect(await onboardingOf(a.browser)).toBeNull();
    expect(await t.prisma.auditEvent.count({ where: { action: "account.onboarded", targetId: a.accountId } })).toBe(1);
    await a.browser.post(finish).expect(204);
    expect(await t.prisma.auditEvent.count({ where: { action: "account.onboarded" } })).toBe(1);
  });

  it("leaves out a step whose feature is off, and holds nobody while the flag is off", async () => {
    const a = await signUp();
    await t.setFlag("sites", false);
    expect((await onboardingOf(a.browser)).steps.map((s: { key: string }) => s.key)).toEqual(["team", "brief", "brand"]);
    await t.setFlag("onboarding", false);
    expect(await onboardingOf(a.browser)).toBeNull();
  });

  it("never holds an account made before it, nor anyone but the owner", async () => {
    const old = await fx.account();
    expect((await old.browser.get("/v1/auth/me").expect(200)).body.data.accounts[0].onboarding).toBeNull();
    await old.browser.post(`/v1/accounts/${old.accountId}/onboarding/finish`).expect(204);

    const a = await signUp("owner-2@example.test");
    const m = await fx.member(a.accountId, [a.workspaceId], "member-1@example.test", "admin");
    expect((await m.browser.get("/v1/auth/me").expect(200)).body.data.accounts[0].onboarding).toBeNull();
    expect((await m.browser.post(`/v1/accounts/${a.accountId}/onboarding/intro`).expect(403)).body.errorCode).toBe("forbidden");
  });

  it("lets staff admins see the numbers and skip it for a stuck owner, audited", async () => {
    const a = await signUp();
    await a.browser.post(`/v1/accounts/${a.accountId}/onboarding/intro`).expect(204);
    expect((await admin.get("/v1/admin/onboarding/summary").expect(200)).body.data).toEqual({ onboarding: 1, atStep: { team: 0, brief: 1, brand: 0, store: 0, finish: 0 }, finishedLast7Days: 0, medianMinutes: null, flagOn: true });

    expect((await admin.get(`/v1/admin/customer-accounts/${a.accountId}/onboarding`).expect(200)).body.data).toMatchObject({ state: "onboarding", onboarding: { next: "brief" }, onboardedAt: null });
    await admin.post(`/v1/admin/customer-accounts/${a.accountId}/onboarding/skip`).expect(204);
    expect((await admin.get(`/v1/admin/customer-accounts/${a.accountId}/onboarding`).expect(200)).body.data).toMatchObject({ state: "finished", onboarding: null });
    expect(await onboardingOf(a.browser)).toBeNull();
    expect(await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account.onboarding_skipped" } })).toMatchObject({ targetId: a.accountId, before: { step: "brief" } });
    expect((await admin.post(`/v1/admin/customer-accounts/${a.accountId}/onboarding/skip`).expect(409)).body.errorCode).toBe("conflict");
    expect((await admin.get("/v1/admin/onboarding/summary").expect(200)).body.data).toMatchObject({ onboarding: 0, finishedLast7Days: 1, medianMinutes: 0 });

    await t.createStaff({ username: "test-support-1", role: "support" });
    const support = await newBrowser(t);
    await support.signIn("test-support-1");
    await support.get("/v1/admin/onboarding/summary").expect(403);
  });
});

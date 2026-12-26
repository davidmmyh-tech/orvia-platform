import { FeatureFlags, FLAG_CACHE_MS } from "@/modules/core/flags/flags.module";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

describe("Feature flags and audit events (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  async function signedIn(role: "admin" | "editor") {
    const staff = await t.createStaff({ username: `test-${role}-1`, role });
    const browser = await newBrowser(t);
    await browser.signIn(`test-${role}-1`);
    return { staff, browser };
  }

  describe("flags", () => {
    it("lists every declared flag, off until switched", async () => {
      const { browser } = await signedIn("admin");
      const res = await browser.get("/v1/admin/flags").expect(200);
      expect(res.body.data).toEqual([
        { key: "customer_signup", enabled: false, updatedAt: null, updatedById: null },
        { key: "customer_invites", enabled: false, updatedAt: null, updatedById: null },
        { key: "account_purge_paused", enabled: false, updatedAt: null, updatedById: null },
        { key: "account_recovery", enabled: false, updatedAt: null, updatedById: null },
        { key: "customer_subscriptions", enabled: false, updatedAt: null, updatedById: null },
        { key: "add_ons", enabled: false, updatedAt: null, updatedById: null },
        { key: "sites", enabled: false, updatedAt: null, updatedById: null },
        { key: "storefront", enabled: false, updatedAt: null, updatedById: null },
        { key: "store_payments", enabled: false, updatedAt: null, updatedById: null },
        { key: "site_pages", enabled: false, updatedAt: null, updatedById: null },
        { key: "own_domains", enabled: false, updatedAt: null, updatedById: null },
        { key: "store_messages", enabled: false, updatedAt: null, updatedById: null },
        { key: "support_chat", enabled: false, updatedAt: null, updatedById: null },
        { key: "custom_designs", enabled: false, updatedAt: null, updatedById: null },
        { key: "onboarding", enabled: false, updatedAt: null, updatedById: null },
        { key: "ai_chat", enabled: false, updatedAt: null, updatedById: null },
        { key: "ai_feedback", enabled: false, updatedAt: null, updatedById: null },
        { key: "workspace_brief", enabled: false, updatedAt: null, updatedById: null },
        { key: "brand_assets", enabled: false, updatedAt: null, updatedById: null },
        { key: "ai_media", enabled: false, updatedAt: null, updatedById: null },
        { key: "ai_video", enabled: false, updatedAt: null, updatedById: null },
        { key: "agents", enabled: false, updatedAt: null, updatedById: null },
        { key: "social_publishing", enabled: false, updatedAt: null, updatedById: null },
        { key: "retention_paused", enabled: false, updatedAt: null, updatedById: null },
      ]);
    });

    it("anyone reads the customer-facing flags, signed in or not; staff-only switches are left out", async () => {
      await t.setFlag("customer_signup", true);
      await t.setFlag("account_purge_paused", true);
      const res = await t.http().get("/v1/flags").expect(200);
      expect(res.body.data).toEqual({ customer_signup: true, customer_invites: false, account_recovery: false, customer_subscriptions: false, add_ons: false, sites: false, ai_chat: false, ai_feedback: false, workspace_brief: false, brand_assets: false, ai_media: false, ai_video: false, social_publishing: false, agents: false, store_payments: false, site_pages: false, own_domains: false, store_messages: false, support_chat: false, custom_designs: false });
    });

    it("an admin turns a flag on and off; each change is one audit event with the request id", async () => {
      const { staff, browser } = await signedIn("admin");

      const on = await browser.put("/v1/admin/flags/customer_signup", { enabled: true }).expect(200);
      expect(on.body.data).toMatchObject({ key: "customer_signup", enabled: true, updatedById: staff.id });
      // Setting the same value again changes nothing.
      await browser.put("/v1/admin/flags/customer_signup", { enabled: true }).expect(200);
      await browser.put("/v1/admin/flags/customer_signup", { enabled: false }).expect(200);

      const events = await t.prisma.auditEvent.findMany({ where: { action: "flag.changed" }, orderBy: { occurredAt: "asc" } });
      expect(events).toHaveLength(2);
      expect(events[0]).toMatchObject({
        actorType: "staff",
        actorId: staff.id,
        targetType: "flag",
        targetId: "customer_signup",
        before: { enabled: false },
        after: { enabled: true },
        requestId: on.headers["x-request-id"],
      });
      expect(events[1]).toMatchObject({ before: { enabled: true }, after: { enabled: false } });
    });

    it("code sees a change made in another process once the cache expires", async () => {
      const flags = t.app.get(FeatureFlags);
      expect(await flags.isEnabled("customer_signup")).toBe(false);

      // Another process switches it: written straight to the table.
      await t.prisma.featureFlag.create({ data: { key: "customer_signup", enabled: true, updatedAt: t.clock.now() } });
      expect(await flags.isEnabled("customer_signup")).toBe(false);
      t.clock.advance(FLAG_CACHE_MS);
      expect(await flags.isEnabled("customer_signup")).toBe(true);
    });

    it("refuses an unknown flag and a missing value", async () => {
      const { browser } = await signedIn("admin");
      expect((await browser.put("/v1/admin/flags/no_such_flag", { enabled: true })).body.errorCode).toBe("not_found");
      expect((await browser.put("/v1/admin/flags/customer_signup", {})).body.errorCode).toBe("validation_failed");
    });

    it("refuses an editor", async () => {
      const { browser } = await signedIn("editor");
      expect((await browser.get("/v1/admin/flags")).status).toBe(403);
      expect((await browser.put("/v1/admin/flags/customer_signup", { enabled: true })).status).toBe(403);
      expect(await t.prisma.auditEvent.count()).toBe(0);
    });
  });

  describe("audit trail of staff changes", () => {
    it("records create, password reset and role and status changes, without names or passwords", async () => {
      const { staff: admin, browser } = await signedIn("admin");

      const created = await browser.post("/v1/admin/staff", { username: "test-editor-2", displayName: "Test Editor", role: "editor", password: "test-password-456" }).expect(201);
      const editorId = created.body.data.account.id;
      await browser.post(`/v1/admin/staff/${editorId}/password`, { password: "test-password-789" }).expect(200);
      await browser.patch(`/v1/admin/staff/${editorId}`, { role: "admin", displayName: "Test Renamed" }).expect(200);
      await browser.patch(`/v1/admin/staff/${editorId}`, { active: false }).expect(200);

      const events = await t.prisma.auditEvent.findMany({ where: { targetId: editorId }, orderBy: { occurredAt: "asc" } });
      expect(events.map((event) => [event.action, event.before, event.after])).toEqual([
        ["staff.created", null, { role: "editor" }],
        ["staff.password_reset", null, null],
        ["staff.updated", { role: "editor" }, { role: "admin", displayNameChanged: true }],
        ["staff.updated", { active: true }, { active: false }],
      ]);
      expect(events.every((event) => event.actorId === admin.id)).toBe(true);
      expect(JSON.stringify(events)).not.toMatch(/Test Editor|Test Renamed|test-password/);
    });
  });

  describe("audit list", () => {
    it("pages newest first and filters by target", async () => {
      const { browser } = await signedIn("admin");
      for (const enabled of [true, false, true]) {
        await browser.put("/v1/admin/flags/customer_signup", { enabled }).expect(200);
        t.clock.advance(1_000);
      }

      const first = await browser.get("/v1/admin/audit-events?targetType=flag&targetId=customer_signup&limit=2").expect(200);
      expect(first.body.data.items.map((item: { after: unknown }) => item.after)).toEqual([{ enabled: true }, { enabled: false }]);
      expect(first.body.data.nextCursor).toEqual(expect.any(String));

      const second = await browser.get(`/v1/admin/audit-events?targetType=flag&limit=2&cursor=${first.body.data.nextCursor}`).expect(200);
      expect(second.body.data.items.map((item: { after: unknown }) => item.after)).toEqual([{ enabled: true }]);
      expect(second.body.data.nextCursor).toBeNull();

      expect((await browser.get("/v1/admin/audit-events?cursor=not-a-cursor")).body.errorCode).toBe("bad_request");
    });

    it("refuses an editor", async () => {
      const { browser } = await signedIn("editor");
      expect((await browser.get("/v1/admin/audit-events")).status).toBe(403);
    });
  });
});

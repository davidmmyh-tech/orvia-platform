import { Test } from "@nestjs/testing";
import type { Redis } from "ioredis";
import { Clock } from "@/infra/clock/clock";
import { InfraModule } from "@/infra/infra.module";
import { REDIS } from "@/infra/redis/redis.module";
import { age, anonymise, custom, expire, moduleRules, type RegisteredRule, type RetentionRule, withParent } from "@/infra/retention/retention-rule";
import { RETENTION_FAILED_CODE, RetentionRunner } from "@/infra/retention/retention-runner";
import { RetentionJobsModule } from "@/modules/core/retention/retention.jobs.module";
import { Retention } from "@/modules/core/retention/retention.module";
import { AccountsJobsModule } from "@/modules/core/accounts/accounts.jobs.module";
import { DesignsJobsModule } from "@/modules/core/designs/designs.jobs.module";
import { RetentionRulesModule } from "@/bootstrap/retention.rules";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("Data retention (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  const runner = () => t.app.get(RetentionRunner, { strict: false });
  const retention = () => t.app.get(Retention, { strict: false });
  const rule = (declared: RetentionRule): RegisteredRule => moduleRules("test", [declared])[0]!;
  const daysAgo = (days: number) => new Date(t.clock.now().getTime() - days * DAY_MS);

  async function signedIn(role: "admin" | "editor") {
    const staff = await t.createStaff({ username: `test-${role}-1`, role });
    const browser = await newBrowser(t);
    await browser.signIn(`test-${role}-1`);
    return { staff, browser };
  }

  /** Pending sign-ups, each expiring the given number of days from now (negative: already expired). */
  const signups = (expiresInDays: number[]) =>
    t.prisma.pendingSignup.createMany({
      data: expiresInDays.map((days, index) => ({
        email: `test-signup-${index}@example.test`,
        name: `Test signup ${index}`,
        passwordHash: "test-hash",
        locale: "en" as const,
        businessName: "test-team-1",
        tokenHash: `test-token-${index}`,
        expiresAt: daysAgo(-days),
        createdAt: t.clock.now(),
      })),
    });

  const oldRun = (days: number, mode: "live" | "dry" = "live") =>
    t.prisma.retentionRun.create({ data: { ruleId: "test.seed", mode, status: "ok", startedAt: daysAgo(days), finishedAt: daysAgo(days) } });

  const expiredSignups = rule(expire({ id: "test.signups", model: "PendingSignup", personalData: true, field: "expiresAt", description: "Expired sign-ups are removed." }));

  describe("the runner", () => {
    it("expire deletes only rows whose date has passed, and records the run", async () => {
      await signups([-2, -1, 3]);
      const run = await runner().run(expiredSignups, { mode: "live" });

      expect(run).toMatchObject({ ruleId: "test.signups", mode: "live", status: "ok", rowsDeleted: 2, rowsAnonymised: 0, moreLeft: false, errorCode: null, requestedById: null });
      expect(await t.prisma.pendingSignup.findMany({ select: { email: true } })).toEqual([{ email: "test-signup-2@example.test" }]);
      expect(await t.prisma.retentionRun.count({ where: { ruleId: "test.signups" } })).toBe(1);
    });

    it("running twice deletes nothing more", async () => {
      await signups([-2, -1]);
      await runner().run(expiredSignups, { mode: "live" });
      expect(await runner().run(expiredSignups, { mode: "live" })).toMatchObject({ status: "ok", rowsDeleted: 0 });
    });

    it("a dry run counts what the live run then deletes, and deletes nothing", async () => {
      await signups([-2, -1, -1, 3]);
      const dry = await runner().run(expiredSignups, { mode: "dry" });
      expect(dry).toMatchObject({ mode: "dry", status: "ok", rowsDeleted: 3 });
      expect(await t.prisma.pendingSignup.count()).toBe(4);

      const live = await runner().run(expiredSignups, { mode: "live" });
      expect(live).toMatchObject({ rowsDeleted: 3 });
    });

    it("works through every row in batches", async () => {
      await signups([-1, -1, -1, -1, -1]);
      expect(await runner().run(expiredSignups, { mode: "live", batchSize: 2 })).toMatchObject({ rowsDeleted: 5, moreLeft: false });
      expect(await t.prisma.pendingSignup.count()).toBe(0);
    });

    it("stops at its time budget with rows left, and the next run continues", async () => {
      await signups([-1, -1, -1, -1, -1]);
      expect(await runner().run(expiredSignups, { mode: "live", batchSize: 2, budgetMs: 0 })).toMatchObject({ status: "ok", rowsDeleted: 2, moreLeft: true });
      expect(await t.prisma.pendingSignup.count()).toBe(3);
      expect(await runner().run(expiredSignups, { mode: "live", batchSize: 5 })).toMatchObject({ rowsDeleted: 3, moreLeft: false });
    });

    it("age deletes rows older than its days, narrowed by its where", async () => {
      const [oldDry, , recentDry] = [await oldRun(40, "dry"), await oldRun(40, "live"), await oldRun(5, "dry")];
      const oldDryRuns = rule(age({ id: "test.dry_runs", model: "RetentionRun", personalData: false, field: "startedAt", days: 30, where: { mode: "dry" }, description: "Old dry runs go." }));

      expect(await runner().run(oldDryRuns, { mode: "live" })).toMatchObject({ rowsDeleted: 1 });
      const left = await t.prisma.retentionRun.findMany({ where: { ruleId: "test.seed" }, select: { id: true } });
      expect(left.map((run) => run.id)).not.toContain(oldDry.id);
      expect(left.map((run) => run.id)).toContain(recentDry.id);
      expect(left).toHaveLength(2);
    });

    it("anonymise clears only the named fields of old rows, keeps the rows, and counts each once", async () => {
      const event = (days: number) =>
        t.prisma.auditEvent.create({
          data: { occurredAt: daysAgo(days), actorType: "system", action: "test.changed", targetType: "test", targetId: "test-1", before: { enabled: false }, after: { enabled: true }, requestId: "test-request" },
        });
      const [old, recent] = [await event(400), await event(10)];
      const clearOld = rule(
        anonymise({ id: "test.audit_values", model: "AuditEvent", personalData: true, fields: ["before", "after", "requestId"], trigger: { type: "age", field: "occurredAt", days: 365 }, description: "Old values are cleared." }),
      );

      expect(await runner().run(clearOld, { mode: "dry" })).toMatchObject({ rowsAnonymised: 1, rowsDeleted: 0 });
      expect(await runner().run(clearOld, { mode: "live" })).toMatchObject({ rowsAnonymised: 1, rowsDeleted: 0 });
      expect(await t.prisma.auditEvent.findUnique({ where: { id: old.id } })).toMatchObject({ before: null, after: null, requestId: null, action: "test.changed", targetId: "test-1" });
      expect(await t.prisma.auditEvent.findUnique({ where: { id: recent.id } })).toMatchObject({ before: { enabled: false }, after: { enabled: true }, requestId: "test-request" });
      // Already cleared: not matched again.
      expect(await runner().run(clearOld, { mode: "live" })).toMatchObject({ rowsAnonymised: 0 });
    });

    it("a custom rule gets the mode and reports its own counts", async () => {
      const modes: string[] = [];
      const counted = rule(
        custom({
          id: "test.custom",
          model: "PendingSignup",
          personalData: false,
          description: "Counts by hand.",
          run: async (ctx) => {
            modes.push(ctx.mode);
            return { rowsDeleted: await ctx.prisma.pendingSignup.count(), rowsAnonymised: 0 };
          },
        }),
      );
      await signups([1, 2]);
      expect(await runner().run(counted, { mode: "dry" })).toMatchObject({ mode: "dry", rowsDeleted: 2 });
      expect(modes).toEqual(["dry"]);
    });

    it("a rule that fails is recorded with a code, never the error text, and does not throw", async () => {
      const broken = rule(
        custom({
          id: "test.broken",
          model: "PendingSignup",
          personalData: false,
          description: "Always fails.",
          run: async () => {
            throw new Error("test-secret-detail");
          },
        }),
      );
      const run = await runner().run(broken, { mode: "live" });
      expect(run).toMatchObject({ status: "failed", errorCode: RETENTION_FAILED_CODE, rowsDeleted: 0 });
      expect(JSON.stringify(await t.prisma.retentionRun.findMany())).not.toContain("test-secret-detail");
      expect(JSON.stringify(await t.prisma.auditEvent.findMany())).not.toContain("test-secret-detail");
    });

    it("one run at a time per rule: a second is refused while the first holds the lock, and the lock is given back", async () => {
      await t.app.get<Redis>(REDIS).set("retention:lock:test.signups", "another-worker", "PX", 60_000);
      expect(await runner().run(expiredSignups, { mode: "live" })).toBe("locked");
      expect(await t.prisma.retentionRun.count()).toBe(0);

      await t.app.get<Redis>(REDIS).del("retention:lock:test.signups");
      expect(await runner().run(expiredSignups, { mode: "live" })).toMatchObject({ status: "ok" });
      expect(await t.app.get<Redis>(REDIS).exists("retention:lock:test.signups")).toBe(0);
    });

    it("refuses a rule the daily run does not apply", async () => {
      const cascade = rule(withParent({ id: "test.access", model: "WorkspaceAccess", parent: "Workspace", personalData: false, description: "Goes with the workspace." }));
      await expect(runner().run(cascade, { mode: "dry" })).rejects.toThrow("not one the runner applies");
    });

    it("audits a live run as the system, with counts only; a dry run by the daily job is not audited", async () => {
      await signups([-1]);
      await runner().run(expiredSignups, { mode: "dry" });
      expect(await t.prisma.auditEvent.count()).toBe(0);

      const run = await runner().run(expiredSignups, { mode: "live" });
      expect(run).not.toBe("locked");
      const events = await t.prisma.auditEvent.findMany();
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        actorType: "system",
        actorId: null,
        action: "retention.ran",
        targetType: "retention_rule",
        targetId: "test.signups",
        after: { runId: (run as { id: string }).id, status: "ok", rowsDeleted: 1, rowsAnonymised: 0 },
      });
    });
  });

  describe("the daily run", () => {
    it("applies the registry's rules: runs older than 12 months go, the rest stay", async () => {
      const [old, recent] = [await oldRun(400), await oldRun(100)];
      const summary = await retention().runDaily();

      expect(summary).toMatchObject({ paused: false, ok: summary.rules, failed: 0, locked: 0, rowsDeleted: 1 });
      expect(await t.prisma.retentionRun.findUnique({ where: { id: old.id } })).toBeNull();
      expect(await t.prisma.retentionRun.findUnique({ where: { id: recent.id } })).not.toBeNull();
      expect(await t.prisma.retentionRun.findFirst({ where: { ruleId: "retention.runs" } })).toMatchObject({ mode: "live", status: "ok", rowsDeleted: 1 });
    });

    it("retention_paused: nothing is deleted, and each rule's run is recorded as paused", async () => {
      const old = await oldRun(400);
      await t.setFlag("retention_paused", true);

      expect(await retention().runDaily()).toMatchObject({ paused: true, ok: 0, rowsDeleted: 0 });
      expect(await t.prisma.retentionRun.findUnique({ where: { id: old.id } })).not.toBeNull();
      expect(await t.prisma.retentionRun.findFirst({ where: { ruleId: "retention.runs" } })).toMatchObject({ mode: "live", status: "paused", rowsDeleted: 0 });
      expect(await t.prisma.auditEvent.count({ where: { action: "retention.ran" } })).toBe(0);

      await t.setFlag("retention_paused", false);
      expect(await retention().runDaily()).toMatchObject({ paused: false, rowsDeleted: 1 });
    });
  });

  describe("after a backup restore", () => {
    it("runs every rule again and again until nothing is left", async () => {
      await signups([-3, -2, -1, 5]);
      // A budget of zero stops each rule after one batch, as a long clean-up would.
      expect(await retention().runUntilDone({ batchSize: 1, budgetMs: 0 })).toMatchObject({ done: true, passes: 3, rowsDeleted: 3, failed: 0, moreLeft: 0 });
      expect(await t.prisma.pendingSignup.count()).toBe(1);
      expect(await retention().runUntilDone()).toMatchObject({ done: true, passes: 1, rowsDeleted: 0 });
    });

    it("does not pretend to finish while retention is paused", async () => {
      await signups([-1]);
      await t.setFlag("retention_paused", true);
      expect(await retention().runUntilDone()).toMatchObject({ done: false, paused: true, passes: 1 });
      expect(await t.prisma.pendingSignup.count()).toBe(1);
      await t.setFlag("retention_paused", false);
    });

    it("counts what every rule would remove, and removes nothing", async () => {
      await signups([-2, -1, 5]);
      expect(await retention().countAll()).toContainEqual({ ruleId: "auth.pending_signups", rows: 2 });
      expect(await t.prisma.pendingSignup.count()).toBe(3);
    });
  });

  describe("the audit trail", () => {
    const event = (action: string, days: number) =>
      t.prisma.auditEvent.create({ data: { occurredAt: daysAgo(days), actorType: "system", action, targetType: "test", targetId: action, before: { value: 1 }, after: { value: 2 } } });

    it("loses its before and after at 1 year and the event at 2 years", async () => {
      await event("test.recent", 364);
      await event("test.old", 366);
      await event("test.gone", 731);

      expect(await retention().runDaily()).toMatchObject({ failed: 0, rowsDeleted: 1 });
      const left = await t.prisma.auditEvent.findMany({ where: { action: { startsWith: "test." } }, select: { action: true, before: true, after: true }, orderBy: { action: "asc" } });
      expect(left).toEqual([
        { action: "test.old", before: null, after: null },
        { action: "test.recent", before: { value: 1 }, after: { value: 2 } },
      ]);
    });
  });

  describe("recovery requests", () => {
    const request = (name: string, status: "unconfirmed" | "waiting" | "expired" | "approved" | "rejected", requestedDaysAgo: number, decidedDaysAgo?: number) =>
      t.prisma.accountRecoveryRequest.create({
        data: {
          status,
          locale: "en",
          name,
          newEmail: `${name}@example.test`,
          answers: {},
          confirmExpiresAt: daysAgo(requestedDaysAgo - 1),
          requestedAt: daysAgo(requestedDaysAgo),
          decidedAt: decidedDaysAgo === undefined ? null : daysAgo(decidedDaysAgo),
        },
      });

    it("go 90 days after the decision, or after being sent when never confirmed; waiting ones stay", async () => {
      await request("test-decided-old", "approved", 200, 91);
      await request("test-decided-new", "rejected", 200, 89);
      await request("test-expired-old", "expired", 91);
      await request("test-unconfirmed-new", "unconfirmed", 1);
      await request("test-waiting-old", "waiting", 400);

      expect(await retention().runDaily()).toMatchObject({ failed: 0, rowsDeleted: 2 });
      const left = await t.prisma.accountRecoveryRequest.findMany({ select: { name: true }, orderBy: { name: "asc" } });
      expect(left.map((row) => row.name)).toEqual(["test-decided-new", "test-unconfirmed-new", "test-waiting-old"]);
    });
  });

  describe("the worker", () => {
    it("schedules the daily run, applies it, and the admin then sees when the next one is", async () => {
      const old = await oldRun(400);
      const worker = await Test.createTestingModule({ imports: [InfraModule, RetentionRulesModule, RetentionJobsModule, AccountsJobsModule, DesignsJobsModule] })
        .overrideProvider(Clock)
        .useValue(t.clock)
        .compile();
      await worker.init();
      try {
        // The schedule's first job is due at once; wait for the worker to finish it.
        const ran = () => t.prisma.retentionRun.findFirst({ where: { ruleId: "retention.runs", mode: "live" } });
        for (let tries = 0; tries < 100 && !(await ran()); tries++) await new Promise((resolve) => setTimeout(resolve, 100));
        expect(await ran()).toMatchObject({ status: "ok", rowsDeleted: 1, requestedById: null });
        expect(await t.prisma.retentionRun.findUnique({ where: { id: old.id } })).toBeNull();
        // Every rule ran in the worker, the purge included: it reaches its service there.
        expect(await t.prisma.retentionRun.count({ where: { status: "failed" } })).toBe(0);
        expect(await t.prisma.retentionRun.count({ where: { ruleId: "accounts.purge", mode: "live", status: "ok" } })).toBe(1);

        const { browser } = await signedIn("admin");
        const overview = await browser.get("/v1/admin/retention").expect(200);
        expect(overview.body.data.nextRunAt).toEqual(expect.any(String));
      } finally {
        await worker.close();
      }
    });
  });

  describe("the admin", () => {
    it("lists every rule with its setting and its last runs", async () => {
      const { browser } = await signedIn("admin");
      const before = await browser.get("/v1/admin/retention").expect(200);
      expect(before.body.data).toMatchObject({ paused: false, nextRunAt: null });
      expect(before.body.data.rules.find((entry: { id: string }) => entry.id === "retention.runs")).toEqual({
        id: "retention.runs",
        module: "retention",
        kind: "age",
        target: "RetentionRun",
        personalData: false,
        description: "The record of each retention run (counts only) is deleted 12 months after the run.",
        scheduled: true,
        field: "startedAt",
        days: 365,
        parent: null,
        fields: null,
        trigger: null,
        reason: null,
        reviewBy: null,
        legalBasis: null,
        period: null,
        setBy: null,
        lastRun: null,
        lastDryRun: null,
      });

      await retention().runDaily();
      await t.setFlag("retention_paused", true);
      const after = await browser.get("/v1/admin/retention").expect(200);
      expect(after.body.data.paused).toBe(true);
      expect(after.body.data.rules.find((entry: { id: string }) => entry.id === "retention.runs")).toMatchObject({ lastRun: { mode: "live", status: "ok", rowsDeleted: 0 }, lastDryRun: null });
    });

    it("a dry run counts, deletes nothing, works while paused, and is audited as the admin with the request id", async () => {
      const { staff, browser } = await signedIn("admin");
      const old = await oldRun(400);
      await t.setFlag("retention_paused", true);

      const res = await browser.post("/v1/admin/retention/rules/retention.runs/dry-run").expect(200);
      expect(res.body.data).toMatchObject({ ruleId: "retention.runs", mode: "dry", status: "ok", rowsDeleted: 1, rowsAnonymised: 0, requestedById: staff.id, errorCode: null });
      expect(await t.prisma.retentionRun.findUnique({ where: { id: old.id } })).not.toBeNull();

      const events = await t.prisma.auditEvent.findMany({ where: { action: "retention.dry_run_requested" } });
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        actorType: "staff",
        actorId: staff.id,
        targetType: "retention_rule",
        targetId: "retention.runs",
        after: { runId: res.body.data.id, status: "ok", rowsDeleted: 1, rowsAnonymised: 0 },
        requestId: res.headers["x-request-id"],
      });

      const overview = await browser.get("/v1/admin/retention").expect(200);
      expect(overview.body.data.rules.find((entry: { id: string }) => entry.id === "retention.runs")).toMatchObject({ lastRun: null, lastDryRun: { id: res.body.data.id, rowsDeleted: 1 } });
    });

    it("an unknown rule is not found, and a rule being run answers conflict", async () => {
      const { browser } = await signedIn("admin");
      const missing = await browser.post("/v1/admin/retention/rules/nothing.here/dry-run").expect(404);
      expect(missing.body.errorCode).toBe("not_found");

      await t.app.get<Redis>(REDIS).set("retention:lock:retention.runs", "another-worker", "PX", 60_000);
      const busy = await browser.post("/v1/admin/retention/rules/retention.runs/dry-run").expect(409);
      expect(busy.body.errorCode).toBe("conflict");
    });

    it("lists runs newest first, by rule, a page at a time", async () => {
      const { browser } = await signedIn("admin");
      for (const days of [3, 2, 1]) await oldRun(days);
      await t.prisma.retentionRun.create({ data: { ruleId: "test.other", mode: "dry", status: "ok", startedAt: daysAgo(0), finishedAt: daysAgo(0) } });

      const first = await browser.get("/v1/admin/retention/runs?ruleId=test.seed&limit=2").expect(200);
      expect(first.body.data.items.map((run: { startedAt: string }) => run.startedAt)).toEqual([daysAgo(1).toISOString(), daysAgo(2).toISOString()]);
      expect(first.body.data.nextCursor).toEqual(expect.any(String));

      const second = await browser.get(`/v1/admin/retention/runs?ruleId=test.seed&limit=2&cursor=${first.body.data.nextCursor}`).expect(200);
      expect(second.body.data.items.map((run: { startedAt: string }) => run.startedAt)).toEqual([daysAgo(3).toISOString()]);
      expect(second.body.data.nextCursor).toBeNull();

      const all = await browser.get("/v1/admin/retention/runs").expect(200);
      expect(all.body.data.items).toHaveLength(4);
      expect(all.body.data.items[0]).toMatchObject({ ruleId: "test.other", mode: "dry" });

      await browser.get("/v1/admin/retention/runs?cursor=not-a-cursor").expect(400);
    });

    it("is for admins only: editors are refused, and so is no session", async () => {
      const { browser } = await signedIn("editor");
      for (const path of ["/v1/admin/retention", "/v1/admin/retention/runs"]) {
        expect((await browser.get(path).expect(403)).body.errorCode).toBe("forbidden");
        await t.http().get(path).expect(401);
      }
      expect((await browser.post("/v1/admin/retention/rules/retention.runs/dry-run").expect(403)).body.errorCode).toBe("forbidden");
      expect(await t.prisma.retentionRun.count()).toBe(0);
      expect(await t.prisma.auditEvent.count({ where: { action: "retention.dry_run_requested" } })).toBe(0);
    });
  });
});

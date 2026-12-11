import { recentLogs } from "../../src/infra/logger/logger.module";
import { MonitoringService } from "../../src/modules/admin/monitoring/monitoring.module";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

describe("Server monitoring (integration)", () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.reset());
  afterAll(() => t.app.close());

  async function signedIn(role: "admin" | "editor") {
    await t.createStaff({ username: `test-${role}-1`, role });
    const browser = await newBrowser(t);
    await browser.signIn(`test-${role}-1`);
    return browser;
  }

  it("is for admins only", async () => {
    const anonymous = await newBrowser(t);
    expect((await anonymous.get("/v1/admin/monitoring/overview")).status).toBe(401);
    expect((await anonymous.get("/v1/admin/monitoring/logs")).status).toBe(401);

    const editor = await signedIn("editor");
    const refused = await editor.get("/v1/admin/monitoring/overview");
    expect(refused.status).toBe(403);
    expect(refused.body.errorCode).toBe("forbidden");
    expect((await editor.get("/v1/admin/monitoring/logs")).status).toBe(403);
  });

  it("samples the process, the host and the database, and evaluates every rule", async () => {
    const admin = await signedIn("admin");
    await t.app.get(MonitoringService).tick();

    const res = await admin.get("/v1/admin/monitoring/overview").expect(200);
    const overview = res.body.data;
    expect(overview.sampledAt).toBe(t.clock.now().toISOString());
    expect(overview.process).toMatchObject({ nodeVersion: process.version });
    expect(overview.process.heapPercent).toBeGreaterThan(0);
    expect(overview.host.memoryTotalMb).toBeGreaterThan(0);
    expect(overview.database).toMatchObject({ up: true });
    expect(overview.series.length).toBeGreaterThanOrEqual(1);
    expect(overview.rules.map((rule: { id: string }) => rule.id)).toEqual(["eventLoop", "heap", "hostMemory", "disk", "cpu", "serverErrors", "database"]);
    expect(overview.ruleSettings).toContainEqual({ id: "heap", threshold: 85, forSeconds: 300 });
  });

  it("counts requests by route pattern, refused ones included, and leaves health checks out", async () => {
    const admin = await signedIn("admin");
    const editor = await signedIn("editor");
    await editor.get("/v1/admin/monitoring/overview").expect(403);
    await admin.get("/v1/admin/content/entries/contact"); // 200 or 404: either way, counted by its pattern
    await t.http().get("/health").expect(200);

    const { routes, requests } = (await admin.get("/v1/admin/monitoring/overview").expect(200)).body.data;
    const routeNames = routes.map((route: { method: string; route: string }) => `${route.method} ${route.route}`);
    expect(routeNames).toContain("GET /v1/admin/content/entries/:key");
    expect(routeNames).not.toContain("GET /v1/admin/content/entries/contact");
    expect(routeNames.some((name: string) => name.includes("health"))).toBe(false);
    expect(requests.errors4xx).toBeGreaterThanOrEqual(1);
  });

  it("lists recent log lines, newest first, from the level asked for up", async () => {
    const admin = await signedIn("admin");
    // Tests log nothing (LOG_LEVEL=silent): write lines as pino would. Pino into the buffer is unit-tested.
    const line = (level: number, time: number, msg: string, extra: object = {}) => JSON.stringify({ level, time, msg, ...extra }) + "\n";
    recentLogs.write(line(30, 1_000, "info line"));
    recentLogs.write(line(40, 2_000, "Staff login failed", { event: "auth.staff_login_failed", reason: "wrong_password" }));
    recentLogs.write(line(50, 3_000, "Unhandled error", { req: { id: "req-9", method: "GET", path: "/v1/x" } }));

    const res = await admin.get("/v1/admin/monitoring/logs?level=warn&limit=2").expect(200);
    expect(res.body.data.items).toEqual([
      expect.objectContaining({ level: "error", message: "Unhandled error", requestId: "req-9" }),
      expect.objectContaining({ level: "warn", event: "auth.staff_login_failed", fields: expect.objectContaining({ reason: "wrong_password" }) }),
    ]);
  });

  it("pages back with the cursor, within a search", async () => {
    const admin = await signedIn("admin");
    for (let n = 1; n <= 5; n += 1) recentLogs.write(JSON.stringify({ level: 30, time: n, msg: `paging-test ${n}` }) + "\n");

    const first = (await admin.get("/v1/admin/monitoring/logs?q=paging-test&limit=3").expect(200)).body.data;
    expect(first.items.map((entry: { message: string }) => entry.message)).toEqual(["paging-test 5", "paging-test 4", "paging-test 3"]);
    expect(first.nextCursor).toBe(first.items[2].id);

    const second = (await admin.get(`/v1/admin/monitoring/logs?q=paging-test&limit=3&before=${first.nextCursor}`).expect(200)).body.data;
    expect(second).toEqual({ items: [expect.objectContaining({ message: "paging-test 2" }), expect.objectContaining({ message: "paging-test 1" })], nextCursor: null });
  });

  it("refuses an unknown level, a long search and a cursor or limit out of range", async () => {
    const admin = await signedIn("admin");
    const res = await admin.get(`/v1/admin/monitoring/logs?level=loud&limit=900&before=0&q=${"x".repeat(201)}`);
    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(expect.arrayContaining(["level", "limit", "before", "q"].map((field) => expect.objectContaining({ field }))));
  });
});

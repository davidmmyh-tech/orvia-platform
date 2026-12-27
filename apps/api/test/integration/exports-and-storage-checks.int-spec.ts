// First: real log lines are written, so the spec can check them for leaks.
import { savedEnv } from "./customer-auth.env";
import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import { strFromU8, unzipSync } from "fflate";
import sharp from "sharp";
import { RETENTION_RULE_LIST } from "@/bootstrap/retention.rules";
import { ProviderUnavailable } from "@/infra/providers/provider-error";
import type { SimulatedStorage } from "@/infra/providers/storage/adapters/simulated-storage.adapter";
import { FILE_STORAGE } from "@/infra/providers/storage/file-storage.port";
import { RetentionRunner } from "@/infra/retention/retention-runner";
import { AccountDeletions } from "@/modules/core/accounts/accounts.module";
import { EXPORT_QUEUE, ExportBuilder } from "@/modules/core/exports/exports.module";
import { StorageChecks, StorageCleanup } from "@/modules/core/files/files.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_SUCH_ID = "0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f";

/**
 * docs/features/customer-accounts/deleting-accounts-and-users.md (Export) and
 * docs/features/files-and-storage.md (The nightly check, Admin).
 */
describe("Exports, the purge of files and the storage check (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let storage: SimulatedStorage;
  let admin: Browser;
  let jpeg: Buffer;
  const logs: string[] = [];
  let writeSpy: jest.SpyInstance;

  beforeAll(async () => {
    writeSpy = jest.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      logs.push(String(chunk));
      return true;
    });
    t = await createTestApp();
    storage = t.app.get<SimulatedStorage>(FILE_STORAGE);
    jpeg = await sharp({ create: { width: 200, height: 200, channels: 3, background: { r: 30, g: 120, b: 200 } } })
      .jpeg()
      .toBuffer();
  });

  beforeEach(async () => {
    await t.reset();
    storage.blobs.clear();
    storage.failWith = null;
    logs.length = 0;
    await t.setFlag("brand_assets", true);
    await t.app.get<Queue>(getQueueToken(EXPORT_QUEUE)).obliterate({ force: true });
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });

  afterAll(async () => {
    writeSpy.mockRestore();
    process.env.TRUST_PROXY = savedEnv.TRUST_PROXY;
    process.env.LOG_LEVEL = savedEnv.LOG_LEVEL;
    await t.app.close();
  });

  async function setUp() {
    const a = await fx.account();
    const workspaceId = a.workspaces[0]!.id;
    return { ...a, workspaceId, files: `/v1/workspaces/${workspaceId}/files`, exports: `/v1/accounts/${a.accountId}/exports` };
  }
  const upload = async (a: { browser: Browser; files: string }, name = "summer tote.jpg") =>
    (await a.browser.upload(a.files, { kind: "photo" }, { bytes: jpeg, name }).expect(201)).body.data as { id: string; sizeBytes: number };
  const build = (id: string, lastTry = true) => t.app.get(ExportBuilder).build(id, lastTry);
  const latest = async (a: { browser: Browser; exports: string }) => (await a.browser.get(`${a.exports}/latest`).expect(200)).body.data.export;
  const download = (a: { browser: Browser; exports: string }, id: string) =>
    a.browser
      .get(`${a.exports}/${id}/file`)
      .buffer(true)
      .parse(((res: NodeJS.ReadableStream, done: (error: Error | null, body: Buffer) => void) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      }) as never);
  const queuedKeys = async () => (await t.prisma.storageDeletion.findMany({ select: { storageKey: true } })).map((row) => row.storageKey).sort();
  const check = (options: { force?: boolean } = {}) => t.app.get(StorageChecks).run(options);

  describe("export", () => {
    it("is asked for, built as a ZIP of the account's data and files, emailed, and downloaded by the owner only", async () => {
      const a = await setUp();
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const other = await fx.account("owner-2@example.test", ["Other Business"]);
      const photo = await upload(a);
      await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: await sharp(jpeg).png().toBuffer(), name: "logo.png" }).expect(201);
      expect(await latest(a)).toBeNull();

      expect((await member.browser.post(a.exports).expect(403)).body.errorCode).toBe("forbidden");
      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      expect(asked).toEqual({ id: asked.id, status: "queued", createdAt: t.clock.now().toISOString(), expiresAt: null, sizeBytes: null });
      // Asking again while it is prepared answers the same one, and queues nothing more.
      expect((await a.browser.post(a.exports).expect(200)).body.data.id).toBe(asked.id);
      expect(await t.prisma.accountExport.count()).toBe(1);
      expect(await t.app.get<Queue>(getQueueToken(EXPORT_QUEUE)).getJobCounts("waiting", "delayed", "prioritized")).toMatchObject({ waiting: 1 });
      // Not ready: nothing to download yet.
      await a.browser.get(`${a.exports}/${asked.id}/file`).expect(404);

      await build(asked.id);
      const ready = await latest(a);
      expect(ready).toMatchObject({ id: asked.id, status: "ready", expiresAt: new Date(t.clock.now().getTime() + 7 * DAY_MS).toISOString() });
      expect(ready.sizeBytes).toBeGreaterThan(photo.sizeBytes);
      expect((await t.emails()).filter((email) => email.template === "export_ready")).toEqual([
        { template: "export_ready", to: "owner-1@example.test", locale: "en", params: { name: "Test Owner", link: expect.stringMatching(new RegExp(`/accounts/${a.accountId}/settings$`)), expiresOn: ready.expiresAt } },
      ]);

      const res = await download(a, asked.id).expect(200);
      expect(res.headers["content-type"]).toBe("application/zip");
      expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="orvistra-export-\d{4}-\d{2}-\d{2}\.zip"$/);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(Number(res.headers["content-length"])).toBe(ready.sizeBytes);

      const zip = unzipSync(new Uint8Array(res.body as Buffer));
      const text = strFromU8(zip["data.json"]!);
      const data = JSON.parse(text);
      expect(data).toMatchObject({ exportVersion: 7, account: { id: a.accountId } });
      expect(data.workspaces.map((w: { name: string }) => w.name)).toEqual(["Test Business 1", "Test Business 2"]);
      expect(data.briefs).toHaveLength(2);
      // Business details are in it for a workspace that saved some (business-details.md): none here.
      expect(data.businessDetails).toEqual([]);
      expect(data.brands).toHaveLength(2);
      // No store has products here: catalog.int-spec.ts has one that does.
      expect(data.products).toEqual([]);
      expect(data.members).toEqual([
        expect.objectContaining({ email: "owner-1@example.test", role: "owner", workspaceIds: a.workspaces.map((w) => w.id) }),
        expect.objectContaining({ email: "member-1@example.test", role: "member", workspaceIds: [a.workspaceId] }),
      ]);
      // The two files, by id, in their workspace's folder; no thumbnails.
      expect(data.files).toHaveLength(2);
      const listed = data.files.find((file: { id: string }) => file.id === photo.id);
      // Its own size: the thumbnail, which the storage limit also counts, is not in the export.
      expect(listed).toMatchObject({ kind: "photo", name: "summer tote.jpg", mimeType: "image/jpeg", sizeBytes: storage.blobs.get(`workspaces/${a.workspaceId}/${photo.id}.jpg`)!.length, path: `files/${a.workspaceId}/${photo.id}.jpg` });
      expect(Object.keys(zip).sort()).toEqual(["data.json", ...data.files.map((file: { path: string }) => file.path)].sort());
      expect(Buffer.from(zip[listed.path]!).equals(storage.blobs.get(`workspaces/${a.workspaceId}/${photo.id}.jpg`)!)).toBe(true);
      for (const secret of ["passwordHash", "$argon2", "tokenHash", "storageKey", "sha256"]) expect(text).not.toContain(secret);

      // Nobody else: not a member, not another account's owner through their own account.
      await member.browser.get(`${a.exports}/${asked.id}/file`).expect(403);
      await member.browser.get(`${a.exports}/latest`).expect(403);
      await other.browser.get(`${a.exports}/${asked.id}/file`).expect(404);
      await other.browser.get(`/v1/accounts/${other.accountId}/exports/${asked.id}/file`).expect(404);
      await a.browser.get(`${a.exports}/${NO_SUCH_ID}/file`).expect(404);
      await (await newBrowser(t)).get(`${a.exports}/latest`).expect(401);

      const logged = logs.join("\n");
      for (const event of ["exports.requested", "exports.built", "exports.downloaded"]) expect(logged).toContain(event);
      for (const secret of ["summer tote", "owner-1@example.test", "Test Owner", "Test Business 1"]) expect(logged).not.toContain(secret);
    });

    it("a new export replaces the last, whose ZIP is removed", async () => {
      const a = await setUp();
      const first = (await a.browser.post(a.exports).expect(200)).body.data;
      await build(first.id);
      const firstKey = `exports/${a.accountId}/${first.id}.zip`;
      expect(storage.blobs.has(firstKey)).toBe(true);

      t.clock.advance(60_000);
      const second = (await a.browser.post(a.exports).expect(200)).body.data;
      expect(second.id).not.toBe(first.id);
      expect(await t.prisma.accountExport.count()).toBe(1);
      expect(await queuedKeys()).toEqual([firstKey]);
      await t.app.get(StorageCleanup).drain();
      expect(storage.blobs.has(firstKey)).toBe(false);
      await a.browser.get(`${a.exports}/${first.id}/file`).expect(404);
    });

    it("a file whose blob is gone is said so in data.json, and the rest is exported", async () => {
      const a = await setUp();
      const kept = await upload(a, "kept.jpg");
      t.clock.advance(1_000);
      const lost = await upload(a, "lost.jpg");
      storage.blobs.delete(`workspaces/${a.workspaceId}/${lost.id}.jpg`);

      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      await build(asked.id);
      expect(await t.prisma.accountExport.findUniqueOrThrow({ where: { id: asked.id } })).toMatchObject({ status: "ready", fileCount: 1, missingCount: 1 });
      const zip = unzipSync(new Uint8Array((await download(a, asked.id).expect(200)).body as Buffer));
      const data = JSON.parse(strFromU8(zip["data.json"]!));
      expect(data.files.find((file: { id: string }) => file.id === lost.id)).toMatchObject({ path: null, missing: true });
      expect(Object.keys(zip).sort()).toEqual(["data.json", `files/${a.workspaceId}/${kept.id}.jpg`].sort());
    });

    it("a build that fails is tried again, then marked failed; nothing half-written is left, and asking again starts a new one", async () => {
      const a = await setUp();
      await upload(a);
      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      const before = new Set(storage.blobs.keys());

      storage.failWith = new ProviderUnavailable("storage_eio", { retryable: false });
      await expect(build(asked.id, false)).rejects.toBeDefined();
      expect(await latest(a)).toMatchObject({ id: asked.id, status: "queued" });
      await expect(build(asked.id, true)).rejects.toBeDefined();
      storage.failWith = null;
      expect(await latest(a)).toMatchObject({ id: asked.id, status: "failed", expiresAt: null, sizeBytes: null });
      expect(await t.prisma.accountExport.findUniqueOrThrow({ where: { id: asked.id } })).toMatchObject({ errorCode: "storage_eio", attempts: 2 });
      expect(new Set(storage.blobs.keys())).toEqual(before);
      expect((await t.emails()).some((email) => email.template === "export_ready")).toBe(false);
      await a.browser.get(`${a.exports}/${asked.id}/file`).expect(404);

      const again = (await a.browser.post(a.exports).expect(200)).body.data;
      expect(again).toMatchObject({ status: "queued" });
      expect(again.id).not.toBe(asked.id);
      await build(again.id);
      expect(await latest(a)).toMatchObject({ id: again.id, status: "ready" });
      // Building one that is ready, or one that is gone, does nothing.
      await build(again.id);
      await build(asked.id);
      expect((await t.emails()).filter((email) => email.template === "export_ready")).toHaveLength(1);
    });

    it("expires after 7 days: it cannot be downloaded, and the daily run deletes it with its ZIP", async () => {
      const a = await setUp();
      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      await build(asked.id);
      t.clock.advance(7 * DAY_MS - 1_000);
      await download(a, asked.id).expect(200);

      t.clock.advance(1_000);
      // The session ended in those 7 days.
      await a.browser.signInCustomer("owner-1@example.test");
      expect(await latest(a)).toBeNull();
      await a.browser.get(`${a.exports}/${asked.id}/file`).expect(404);

      const rule = RETENTION_RULE_LIST.find((entry) => entry.id === "exports.exports")!;
      expect(await t.app.get(RetentionRunner, { strict: false }).run(rule, { mode: "live" })).toMatchObject({ status: "ok", rowsDeleted: 1 });
      expect(await t.prisma.accountExport.count()).toBe(0);
      await t.app.get(StorageCleanup).drain();
      expect([...storage.blobs.keys()].filter((key) => key.startsWith("exports/"))).toEqual([]);
    });

    it("still works while the account's deletion is scheduled", async () => {
      const a = await setUp();
      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      await build(asked.id);
      expect(await latest(a)).toMatchObject({ status: "ready" });
      await download(a, asked.id).expect(200);
    });
  });

  describe("the purge", () => {
    it("deleting the account removes every file, thumbnail and export from storage", async () => {
      const a = await setUp();
      const keep = await fx.account("owner-2@example.test", ["Other Business"]);
      const kept = (await keep.browser.upload(`/v1/workspaces/${keep.workspaces[0]!.id}/files`, { kind: "photo" }, { bytes: jpeg, name: "theirs.jpg" }).expect(201)).body.data;
      await upload(a);
      await a.browser.upload(`/v1/workspaces/${a.workspaces[1]!.id}/files`, { kind: "photo" }, { bytes: jpeg, name: "second.jpg" }).expect(201);
      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      await build(asked.id);
      const mine = [...storage.blobs.keys()].filter((key) => !key.includes(keep.workspaces[0]!.id)).sort();
      // Two photos with a thumbnail each, and the ZIP.
      expect(mine).toHaveLength(5);

      await a.browser.post(`/v1/accounts/${a.accountId}/deletion`).expect(201);
      t.clock.advance(14 * DAY_MS);
      await t.app.get(AccountDeletions).purgeDue();

      expect(await t.prisma.workspaceFile.count({ where: { workspaceId: { in: a.workspaces.map((w) => w.id) } } })).toBe(0);
      expect(await t.prisma.accountExport.count()).toBe(0);
      expect(await queuedKeys()).toEqual(mine);
      expect(await t.app.get(StorageCleanup).drain()).toEqual({ removed: 5, failed: 0 });
      // Only the other account's file and its thumbnail are left.
      expect(storage.blobs.size).toBe(2);
      expect([...storage.blobs.keys()].every((key) => key.startsWith(`workspaces/${keep.workspaces[0]!.id}/`))).toBe(true);
      // Their session ended in those 14 days.
      await keep.browser.signInCustomer("owner-2@example.test");
      await keep.browser.get(`/v1/workspaces/${keep.workspaces[0]!.id}/files/${kept.id}/content`).expect(200);
    });
  });

  describe("the storage check", () => {
    it("removes blobs with no row, reports files with no blob, and leaves the rest", async () => {
      const a = await setUp();
      const fine = await upload(a, "fine.jpg");
      t.clock.advance(1_000);
      const lost = await upload(a, "lost.jpg");
      const asked = (await a.browser.post(a.exports).expect(200)).body.data;
      await build(asked.id);
      // A deleted file whose blob still waits for the worker: not an orphan.
      t.clock.advance(1_000);
      const deleted = await upload(a, "deleted.jpg");
      await a.browser.delete(`${a.files}/${deleted.id}`).expect(204);

      storage.blobs.delete(`workspaces/${a.workspaceId}/${lost.id}.jpg`);
      storage.blobs.set(`workspaces/${a.workspaceId}/${NO_SUCH_ID}.jpg`, Buffer.from("orphan"));
      storage.blobs.set(`exports/${a.accountId}/${NO_SUCH_ID}.zip`, Buffer.from("orphan"));
      storage.blobs.set("something-else/kept.bin", Buffer.from("not ours to judge"));
      const blobsBefore = storage.blobs.size;

      // A file just uploaded may still be on its way: not reported yet.
      expect(await check()).toMatchObject({ blobs: blobsBefore - 1, orphans: 2, orphansRemoved: 2, held: false, missing: 0, errorCode: null });
      expect(storage.blobs.has(`workspaces/${a.workspaceId}/${NO_SUCH_ID}.jpg`)).toBe(false);
      expect(storage.blobs.has(`exports/${a.accountId}/${NO_SUCH_ID}.zip`)).toBe(false);
      expect(storage.blobs.has("something-else/kept.bin")).toBe(true);
      expect(storage.blobs.has(`workspaces/${a.workspaceId}/${fine.id}.jpg`)).toBe(true);
      expect(storage.blobs.has(`exports/${a.accountId}/${asked.id}.zip`)).toBe(true);
      expect(storage.blobs.has(`workspaces/${a.workspaceId}/${deleted.id}.jpg`)).toBe(true);

      t.clock.advance(11 * 60_000);
      const second = await check();
      expect(second).toMatchObject({ orphans: 0, orphansRemoved: 0, missing: 1, missingFileIds: [lost.id], startedById: null });
      expect(second.finishedAt).not.toBeNull();
      // The row is reported, not removed: a person decides.
      expect(await t.prisma.workspaceFile.count({ where: { id: lost.id } })).toBe(1);

      const logged = logs.join("\n");
      expect(logged).toContain("file.storage_checked");
      for (const secret of ["fine.jpg", "lost.jpg", NO_SUCH_ID]) expect(logged).not.toContain(secret);
    });

    it("holds when too many blobs have no row, until staff force it", async () => {
      const a = await setUp();
      await upload(a);
      for (let i = 0; i < 21; i += 1) storage.blobs.set(`workspaces/${a.workspaceId}/orphan-${i}.jpg`, Buffer.from("x"));

      expect(await check()).toMatchObject({ blobs: 23, orphans: 21, orphansRemoved: 0, held: true });
      expect(storage.blobs.size).toBe(23);
      expect(await check({ force: true })).toMatchObject({ orphans: 21, orphansRemoved: 21, held: false });
      expect(storage.blobs.size).toBe(2);
    });

    it("records a check that could not run", async () => {
      storage.failWith = new ProviderUnavailable("storage_eio", { retryable: false });
      expect(await check()).toMatchObject({ errorCode: "storage_eio", blobs: 0 });
      storage.failWith = null;
      expect(logs.join("\n")).toContain("file.storage_check_failed");
    });
  });

  describe("staff", () => {
    it("an admin reads the storage numbers and the workspaces that take the most; an editor does not", async () => {
      const a = await setUp();
      const photo = await upload(a);
      const second = `/v1/workspaces/${a.workspaces[1]!.id}/files`;
      await a.browser.upload(second, { kind: "photo" }, { bytes: jpeg, name: "a.jpg" }).expect(201);
      await a.browser.upload(second, { kind: "photo" }, { bytes: jpeg, name: "b.jpg" }).expect(201);
      await a.browser.post(a.exports).expect(200);
      await t.prisma.storageDeletion.createMany({ data: [{ storageKey: "workspaces/x/stuck.jpg", attempts: 20, lastError: "storage_eio" }, { storageKey: "workspaces/x/waiting.jpg" }] });
      await check();

      const numbers = (await admin.get("/v1/admin/storage").expect(200)).body.data;
      const bytes = (id: string) => t.prisma.workspace.findUniqueOrThrow({ where: { id } }).then((w) => Number(w.storageBytes));
      const [first, other] = [await bytes(a.workspaceId), await bytes(a.workspaces[1]!.id)];
      // What a file takes counts its thumbnail.
      expect(first).toBe(photo.sizeBytes);
      expect(numbers).toMatchObject({
        totalBytes: first + other,
        files: 3,
        workspaces: 2,
        uploading: 0,
        failedUploads: 0,
        deletionsQueued: 2,
        deletionsStuck: 1,
        exportsInProgress: 1,
        exportsFailed: 0,
        uploadsDone: 3,
        days: 30,
        lastCheck: { blobs: 6, orphans: 0, held: false, missing: 0, missingFileIds: [], errorCode: null, byStaff: false },
      });

      const page = (await admin.get("/v1/admin/storage/workspaces").expect(200)).body.data;
      expect(page).toEqual({
        items: [
          { workspaceId: a.workspaces[1]!.id, workspaceName: "Test Business 2", accountId: a.accountId, bytes: other, files: 2 },
          { workspaceId: a.workspaceId, workspaceName: "Test Business 1", accountId: a.accountId, bytes: first, files: 1 },
        ],
        total: 2,
        page: 1,
        pageSize: 25,
      });
      expect((await admin.get("/v1/admin/storage/workspaces?page=2").expect(200)).body.data.items).toEqual([]);
      await admin.get("/v1/admin/storage/workspaces?page=0").expect(400);

      const editor = await newBrowser(t);
      await editor.signIn("test-editor-1");
      for (const path of ["/v1/admin/storage", "/v1/admin/storage/workspaces"]) await editor.get(path).expect(403);
      await editor.post("/v1/admin/storage/checks", {}).expect(403);
      await editor.post("/v1/admin/storage/deletions/retry").expect(403);
      await (await newBrowser(t)).get("/v1/admin/storage").expect(401);
      await a.browser.get("/v1/admin/storage").expect(401);
    });

    it("an admin reads and changes the storage settings, with an audit event; an editor does not", async () => {
      const path = "/v1/admin/storage/settings";
      expect((await admin.get(path).expect(200)).body.data).toEqual({ baseStorageMb: 100, madeFileKeepDays: 4, revision: 0, updatedAt: null });
      expect((await admin.put(path, { baseStorageMb: 250, madeFileKeepDays: 7, revision: 0 }).expect(200)).body.data).toMatchObject({ baseStorageMb: 250, madeFileKeepDays: 7, revision: 1 });
      expect((await admin.put(path, { baseStorageMb: 300, madeFileKeepDays: 7, revision: 0 }).expect(409)).body.errorCode).toBe("conflict");
      expect((await admin.put(path, { baseStorageMb: -1, madeFileKeepDays: 0, revision: 1 }).expect(400)).body.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: "baseStorageMb" }), expect.objectContaining({ field: "madeFileKeepDays" })]));
      const [event] = await t.prisma.auditEvent.findMany({ where: { action: "storage.settings_updated" } });
      expect(event).toMatchObject({ before: { baseStorageMb: 100, madeFileKeepDays: 4 }, after: { baseStorageMb: 250, madeFileKeepDays: 7 } });

      await t.createStaff({ username: "test-editor-2", role: "editor" });
      const editor = await newBrowser(t);
      await editor.signIn("test-editor-2");
      await editor.get(path).expect(403);
      await editor.put(path, { baseStorageMb: 1, madeFileKeepDays: 1, revision: 1 }).expect(403);
    });

    it("an admin puts stuck removals back in line and starts a check, each with an audit event", async () => {
      await t.prisma.storageDeletion.createMany({ data: [{ storageKey: "workspaces/x/stuck.jpg", attempts: 20, lastError: "storage_eio" }, { storageKey: "workspaces/x/trying.jpg", attempts: 3 }] });
      storage.blobs.set("workspaces/x/stuck.jpg", Buffer.from("x"));

      expect((await admin.post("/v1/admin/storage/deletions/retry").expect(200)).body.data).toEqual({ count: 1 });
      expect((await t.prisma.storageDeletion.findMany({ orderBy: { storageKey: "asc" }, select: { attempts: true } })).map((row) => row.attempts)).toEqual([0, 3]);
      expect(await t.app.get(StorageCleanup).drain()).toEqual({ removed: 2, failed: 0 });
      expect(storage.blobs.size).toBe(0);

      expect((await admin.post("/v1/admin/storage/checks", { force: true }).expect(200)).body.data).toEqual({ queued: true });
      await admin.post("/v1/admin/storage/checks", { force: "yes" }).expect(400);

      const events = await t.prisma.auditEvent.findMany({ where: { action: { startsWith: "storage." } }, orderBy: { occurredAt: "asc" } });
      expect(events.map((event) => [event.action, event.actorType, event.targetType, event.after])).toEqual([
        ["storage.deletions_retried", "staff", "storage", { count: 1 }],
        ["storage.check_requested", "staff", "storage", { force: true }],
      ]);
    });
  });
});

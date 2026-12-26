// First: real log lines are written, so the spec can check them for leaks.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { savedEnv } from "./customer-auth.env";
import sharp from "sharp";
import { ProviderUnavailable } from "@/infra/providers/provider-error";
import type { SimulatedStorage } from "@/infra/providers/storage/adapters/simulated-storage.adapter";
import { FILE_STORAGE } from "@/infra/providers/storage/file-storage.port";
import { StorageCleanup } from "@/modules/core/files/files.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const MB = 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;
const NO_SUCH_ID = "0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f";

const picture = (width = 800, height = 600) => sharp({ create: { width, height, channels: 4, background: { r: 30, g: 120, b: 200, alpha: 1 } } });

/** docs/features/files-and-storage.md */
describe("Files and storage (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let storage: SimulatedStorage;
  let jpeg: Buffer;
  let png: Buffer;
  let webp: Buffer;
  const logs: string[] = [];
  let writeSpy: jest.SpyInstance;

  beforeAll(async () => {
    writeSpy = jest.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      logs.push(String(chunk));
      return true;
    });
    t = await createTestApp();
    storage = t.app.get<SimulatedStorage>(FILE_STORAGE);
    jpeg = await picture()
      .jpeg()
      .withExif({ IFD0: { Artist: "Someone Private" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "30/1 2/1 3/1" } })
      .toBuffer();
    png = await picture(64, 64).png().toBuffer();
    webp = await picture(64, 64).webp().toBuffer();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    storage.blobs.clear();
    storage.failWith = null;
    logs.length = 0;
    await t.setFlag("brand_assets", true);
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
    return { ...a, workspaceId, files: `/v1/workspaces/${workspaceId}/files` };
  }

  const photo = (name = "summer tote.JPG") => ({ bytes: jpeg, name, type: "image/jpeg" });
  const storageBytes = async (workspaceId: string) => Number((await t.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).storageBytes);
  const setStorageLimit = (accountId: string, limit: object) =>
    fx.setPlanLimits(accountId, { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: true }, storageMb: limit });
  const binary = (req: ReturnType<TestApp["http"]>["get"] extends (...args: never[]) => infer R ? R : never) =>
    req.buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    });

  describe("a file's name", () => {
    it("stays as the person wrote it in Arabic, in the list, in search and on download", async () => {
      const a = await setUp();
      const name = "شعار المتجر الجديد.JPG";
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo(name)).expect(201)).body.data;
      expect(file.name).toBe(name);
      expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: file.id } })).originalName).toBe(name);
      expect((await a.browser.get(`${a.files}?q=${encodeURIComponent("المتجر")}`).expect(200)).body.data.items).toMatchObject([{ id: file.id, name }]);
      const download = await a.browser.get(`${a.files}/${file.id}/content?download=1`).expect(200);
      expect(download.headers["content-disposition"]).toBe(`attachment; filename*=UTF-8''${encodeURIComponent("شعار المتجر الجديد.jpg")}`);
    });

    it("the repair migration restores names stored broken, and leaves every other name alone", async () => {
      const a = await setUp();
      const broken = (text: string) => Buffer.from(text, "utf8").toString("latin1");
      const names = ["حقيبة جلدية.png", "summer tote.JPG", "café.png", "شعار.png"];
      const ids: string[] = [];
      for (const name of names) ids.push((await a.browser.upload(a.files, { kind: "photo" }, photo(name)).expect(201)).body.data.id);
      // As the old reader stored them: the first as noise, and one cut in the middle of a letter.
      await t.prisma.workspaceFile.update({ where: { id: ids[0]! }, data: { originalName: broken(names[0]!) } });
      await t.prisma.workspaceFile.update({ where: { id: ids[3]! }, data: { originalName: broken(names[3]!).slice(0, 3) } });

      const sql = readFileSync(join(process.cwd(), "prisma/migrations/20270101120000_repair_file_names/migration.sql"), "utf8");
      await t.prisma.$executeRawUnsafe(sql);
      await t.prisma.$executeRawUnsafe(sql);
      const stored = await Promise.all(ids.map(async (id) => (await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id } })).originalName));
      expect(stored).toEqual(["حقيبة جلدية.png", "summer tote.JPG", "café.png", broken(names[3]!).slice(0, 3)]);
    });
  });

  describe("uploading and reading", () => {
    it("stores a photo without its metadata, with a thumbnail, and counts both against storage", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      expect(file).toMatchObject({ kind: "photo", name: "summer tote.JPG", mimeType: "image/jpeg", width: 800, height: 600, hasThumbnail: true, uploadedByName: "Test Owner" });

      // Two blobs, under the workspace, named by ids: never by the file's name.
      const keys = [...storage.blobs.keys()];
      expect(keys).toHaveLength(2);
      for (const key of keys) expect(key).toMatch(new RegExp(`^workspaces/${a.workspaceId}/[0-9a-f-]{36}\\.(jpg|webp)$`));
      const stored = [...storage.blobs.values()];
      expect(file.sizeBytes).toBe(stored.reduce((sum, blob) => sum + blob.length, 0));
      for (const blob of stored) {
        expect(blob.includes("Someone Private")).toBe(false);
        expect((await sharp(blob).metadata()).exif).toBeUndefined();
      }

      const rows = await t.prisma.workspaceFile.findMany({ where: { workspaceId: a.workspaceId }, orderBy: { kind: "asc" } });
      expect(rows.map((row) => [row.kind, row.status])).toEqual([
        ["photo", "ready"],
        ["variant", "ready"],
      ]);
      expect(rows[1]!.parentId).toBe(rows[0]!.id);
      expect(rows[0]!.sha256).toMatch(/^[0-9a-f]{64}$/);

      expect(await storageBytes(a.workspaceId)).toBe(file.sizeBytes);
      const page = (await a.browser.get(a.files).expect(200)).body.data;
      expect(page).toMatchObject({ total: 1, page: 1, pageSize: 50, workspaceBytes: file.sizeBytes, canManage: true });
      expect(page.items).toEqual([file]);
      const usage = (await a.browser.get(`/v1/accounts/${a.accountId}/usage`).expect(200)).body.data;
      expect(usage.storage).toEqual({ usedBytes: file.sizeBytes, limitBytes: null, unlimited: true, baseBytes: 0 });

      // The log names ids and sizes, never the file.
      const logged = logs.join("");
      expect(logged).toContain("file.uploaded");
      expect(logged).not.toContain("summer tote");
    });

    it("serves the file and its thumbnail through the API, private and inert", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;

      const full = await binary(a.browser.get(`${a.files}/${file.id}/content`)).expect(200);
      expect(full.headers["content-type"]).toBe("image/jpeg");
      expect(full.headers["cache-control"]).toBe("private, max-age=3600, immutable");
      expect(full.headers["x-content-type-options"]).toBe("nosniff");
      expect(full.headers["content-security-policy"]).toBe("default-src 'none'; sandbox");
      expect(full.headers["content-disposition"]).toBe("inline; filename*=UTF-8''summer%20tote.jpg");
      expect(await sharp(full.body as Buffer).metadata()).toMatchObject({ format: "jpeg", width: 800, height: 600 });

      const thumb = await binary(a.browser.get(`${a.files}/${file.id}/content?variant=thumbnail`)).expect(200);
      expect(thumb.headers["content-type"]).toBe("image/webp");
      expect(await sharp(thumb.body as Buffer).metadata()).toMatchObject({ format: "webp", width: 480, height: 360 });

      const download = await a.browser.get(`${a.files}/${file.id}/content?download=1`).expect(200);
      expect(download.headers["content-disposition"]).toBe("attachment; filename*=UTF-8''summer%20tote.jpg");

      expect((await a.browser.get(`${a.files}/${file.id}/content?variant=huge`).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.get(`${a.files}/${NO_SUCH_ID}/content`).expect(404)).body.errorCode).toBe("not_found");
      // A thumbnail is reached through its file, never by its own id.
      const variant = await t.prisma.workspaceFile.findFirstOrThrow({ where: { kind: "variant" } });
      await a.browser.get(`${a.files}/${variant.id}/content`).expect(404);
    });

    it("lists newest first, by kind, without thumbnails", async () => {
      const a = await setUp();
      const first = (await a.browser.upload(a.files, { kind: "photo" }, photo("one.jpg")).expect(201)).body.data;
      t.clock.advance(1000);
      const logo = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: png, name: "logo.png" }).expect(201)).body.data;
      expect(logo).toMatchObject({ kind: "logo", mimeType: "image/png", width: 64, height: 64 });

      const all = (await a.browser.get(a.files).expect(200)).body.data;
      expect(all.items.map((item: { id: string }) => item.id)).toEqual([logo.id, first.id]);
      expect(all.workspaceBytes).toBe(first.sizeBytes + logo.sizeBytes);
      expect((await a.browser.get(`${a.files}?kind=logo`).expect(200)).body.data.items.map((item: { id: string }) => item.id)).toEqual([logo.id]);
      // Only what is a picture, for a place that takes nothing else: not a video, nor a 3D model.
      await t.prisma.workspaceFile.create({ data: { workspaceId: a.workspaces[0]!.id, kind: "generated_video", storageKey: "test-video", mimeType: "video/mp4", sizeBytes: 1, sha256: "x", status: "ready", createdAt: new Date(0) } });
      expect((await a.browser.get(`${a.files}?pictures=1`).expect(200)).body.data).toMatchObject({ total: 2, items: [{ id: logo.id }, { id: first.id }] });
      await t.prisma.workspaceFile.deleteMany({ where: { kind: "generated_video" } });
      expect((await a.browser.get(`${a.files}?page=2`).expect(200)).body.data).toMatchObject({ items: [], total: 2, page: 2 });
      expect((await a.browser.get(`${a.files}?kind=variant`).expect(400)).body.errorCode).toBe("validation_failed");
      // The other workspace of the account has none of them.
      expect((await a.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/files`).expect(200)).body.data).toMatchObject({ items: [], total: 0, workspaceBytes: 0 });
    });
  });

  describe("what is refused", () => {
    it("reads the type from the content, never from the name or the declared type", async () => {
      const a = await setUp();
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const cases: Array<[string, { bytes: Buffer; name: string; type?: string }, number, string]> = [
        ["logo", { bytes: svg, name: "logo.png", type: "image/png" }, 415, "file_type_unsupported"],
        ["logo", { bytes: jpeg, name: "logo.png", type: "image/png" }, 415, "file_type_unsupported"],
        ["photo", { bytes: Buffer.from("%PDF-1.7 not an image"), name: "photo.jpg", type: "image/jpeg" }, 415, "file_type_unsupported"],
        ["photo", { bytes: Buffer.concat([png.subarray(0, 8), Buffer.from("<script>alert(1)</script>")]), name: "photo.png", type: "image/png" }, 422, "file_unreadable"],
        ["photo", { bytes: Buffer.alloc(10 * MB + 1, 1), name: "huge.jpg", type: "image/jpeg" }, 413, "file_too_large"],
        ["video", photo(), 400, "validation_failed"],
      ];
      for (const [kind, file, status, errorCode] of cases) {
        expect((await a.browser.upload(a.files, kind === "logo" ? { kind, slot: "main" } : { kind }, file).expect(status)).body.errorCode).toBe(errorCode);
      }
      expect((await a.browser.upload(a.files, { kind: "photo" }).expect(400)).body.errorCode).toBe("validation_failed");

      expect(storage.blobs.size).toBe(0);
      expect(await t.prisma.workspaceFile.count()).toBe(0);
      expect(await storageBytes(a.workspaceId)).toBe(0);

      // A PNG named .jpg is stored as what it is; a WebP logo is taken.
      expect((await a.browser.upload(a.files, { kind: "photo" }, { bytes: png, name: "really-a-png.jpg", type: "image/jpeg" }).expect(201)).body.data.mimeType).toBe("image/png");
      expect((await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: webp, name: "logo.webp" }).expect(201)).body.data.mimeType).toBe("image/webp");
    });

    it("a member sees and reads files and cannot add or delete; an admin can; an outsider sees nothing", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const other = await fx.account("owner-2@example.test", ["Other Business"]);

      expect((await member.browser.get(a.files).expect(200)).body.data).toMatchObject({ total: 1, canManage: false });
      await member.browser.get(`${a.files}/${file.id}/content?variant=thumbnail`).expect(200);
      expect((await member.browser.upload(a.files, { kind: "photo" }, photo()).expect(403)).body.errorCode).toBe("forbidden");
      expect((await member.browser.delete(`${a.files}/${file.id}`).expect(403)).body.errorCode).toBe("forbidden");
      // A member opens only the workspaces they were given.
      await member.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/files`).expect(404);

      await accountAdmin.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: png, name: "logo.png" }).expect(201);

      // Another account: not its workspace, and not its file through a workspace of their own.
      await other.browser.get(a.files).expect(404);
      await other.browser.get(`${a.files}/${file.id}/content`).expect(404);
      await other.browser.upload(a.files, { kind: "photo" }, photo()).expect(404);
      await other.browser.delete(`${a.files}/${file.id}`).expect(404);
      const theirs = `/v1/workspaces/${other.workspaces[0]!.id}/files`;
      expect((await other.browser.get(`${theirs}/${file.id}/content`).expect(404)).body.errorCode).toBe("not_found");
      expect((await other.browser.delete(`${theirs}/${file.id}`).expect(404)).body.errorCode).toBe("not_found");

      const anonymous = await newBrowser(t);
      await anonymous.get(a.files).expect(401);
      await anonymous.get(`${a.files}/${file.id}/content`).expect(401);
      await anonymous.upload(a.files, { kind: "photo" }, photo()).expect(401);
      expect(await t.prisma.workspaceFile.count({ where: { kind: { not: "variant" } } })).toBe(2);
    });

    it("with brand_assets off nothing is added or deleted; files stay listed and served", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      await t.setFlag("brand_assets", false);

      expect((await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(403)).body.errorCode).toBe("files_closed");
      expect((await a.browser.delete(`${a.files}/${file.id}`).expect(403)).body.errorCode).toBe("files_closed");
      expect((await a.browser.get(a.files).expect(200)).body.data.total).toBe(1);
      await a.browser.get(`${a.files}/${file.id}/content`).expect(200);
    });

    it("an account with no plan adds nothing, and still reads, renames and deletes", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      await fx.endPlan();

      expect((await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(403)).body.errorCode).toBe("plan_required");
      await a.browser.get(`${a.files}/${file.id}/content`).expect(200);
      await a.browser.patch(`${a.files}/${file.id}`, { label: "team" }).expect(200);
      await a.browser.delete(`${a.files}/${file.id}`).expect(204);
    });
  });

  describe("the storage limit", () => {
    it("every account has the base storage on top of its plan's, and keeps it with no plan", async () => {
      const a = await setUp();
      await t.prisma.storageSetting.deleteMany();
      await setStorageLimit(a.accountId, { unlimited: false, max: 1 });
      const usage = async () => (await a.browser.get(`/v1/accounts/${a.accountId}/usage`).expect(200)).body.data;
      // 100 MB unless staff set another number.
      expect((await usage()).storage).toEqual({ usedBytes: 0, limitBytes: 101 * MB, unlimited: false, baseBytes: 100 * MB });
      await t.setBaseStorage(2);
      expect((await usage()).storage).toMatchObject({ limitBytes: 3 * MB, baseBytes: 2 * MB });

      // No plan: the plan's storage goes, the base stays, and a file that fits it is still stored.
      await fx.endPlan();
      expect((await usage()).storage).toMatchObject({ limitBytes: 2 * MB, baseBytes: 2 * MB });
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      expect(await storageBytes(a.workspaceId)).toBe(file.sizeBytes);
      // Past the base with no plan, the way out is a plan.
      await t.prisma.workspace.update({ where: { id: a.workspaces[1]!.id }, data: { storageBytes: 2 * MB } });
      expect((await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(403)).body.errorCode).toBe("plan_required");
    });

    it("refuses the file that would pass the limit, counting every workspace of the account, and stores nothing", async () => {
      const a = await setUp();
      await setStorageLimit(a.accountId, { unlimited: false, max: 1 });
      // The other workspace already holds all but 100 bytes of the account's 1 MB.
      await t.prisma.workspace.update({ where: { id: a.workspaces[1]!.id }, data: { storageBytes: MB - 100 } });

      const refused = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(403)).body;
      expect(refused.errorCode).toBe("storage_full");
      expect(refused.details).toEqual([
        { field: "limitBytes", rule: String(MB) },
        { field: "usedBytes", rule: String(MB - 100) },
      ]);
      expect(storage.blobs.size).toBe(0);
      expect(await t.prisma.workspaceFile.count()).toBe(0);
      expect(await storageBytes(a.workspaceId)).toBe(0);
      const usage = (await a.browser.get(`/v1/accounts/${a.accountId}/usage`).expect(200)).body.data;
      expect(usage.storage).toEqual({ usedBytes: MB - 100, limitBytes: MB, unlimited: false, baseBytes: 0 });

      // With room again, the same file goes in.
      await t.prisma.workspace.update({ where: { id: a.workspaces[1]!.id }, data: { storageBytes: 0 } });
      await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201);
    });

    it("a plan with no storage takes no file", async () => {
      const a = await setUp();
      await setStorageLimit(a.accountId, { unlimited: false, max: 0 });
      expect((await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: png, name: "logo.png" }).expect(403)).body.errorCode).toBe("storage_full");
    });

    it("two uploads at once cannot pass the limit together", async () => {
      const a = await setUp();
      const one = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      await a.browser.delete(`${a.files}/${one.id}`).expect(204);
      // Room for one such file and half of another.
      await setStorageLimit(a.accountId, { unlimited: false, max: 1 });
      await t.prisma.workspace.update({ where: { id: a.workspaces[1]!.id }, data: { storageBytes: MB - Math.floor(one.sizeBytes * 1.5) } });

      const results = await Promise.all([a.browser.upload(a.files, { kind: "photo" }, photo("a.jpg")), a.browser.upload(a.files, { kind: "photo" }, photo("b.jpg"))]);
      expect(results.map((res) => res.status).sort()).toEqual([201, 403]);
      expect(await storageBytes(a.workspaceId)).toBe(one.sizeBytes);
    });
  });

  describe("deleting", () => {
    it("removes the rows and gives the space back at once; the blobs are queued and a job removes them", async () => {
      const a = await setUp();
      const kept = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: png, name: "logo.png" }).expect(201)).body.data;
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      const keys = (await t.prisma.workspaceFile.findMany({ where: { OR: [{ id: file.id }, { parentId: file.id }] } })).map((row) => row.storageKey).sort();

      await a.browser.delete(`${a.files}/${file.id}`).expect(204);
      expect(await t.prisma.workspaceFile.count({ where: { OR: [{ id: file.id }, { parentId: file.id }] } })).toBe(0);
      expect(await storageBytes(a.workspaceId)).toBe(kept.sizeBytes);
      await a.browser.get(`${a.files}/${file.id}/content`).expect(404);
      await a.browser.delete(`${a.files}/${file.id}`).expect(404);
      expect((await t.prisma.storageDeletion.findMany()).map((row) => row.storageKey).sort()).toEqual(keys);
      expect(storage.blobs.size).toBe(4);

      const cleanup = t.app.get(StorageCleanup);
      expect(await cleanup.drain()).toEqual({ removed: 2, failed: 0 });
      expect([...storage.blobs.keys()].some((key) => keys.includes(key))).toBe(false);
      expect(storage.blobs.size).toBe(2);
      expect(await t.prisma.storageDeletion.count()).toBe(0);
      expect(await cleanup.drain()).toEqual({ removed: 0, failed: 0 });
      // The file that was kept is untouched.
      await a.browser.get(`${a.files}/${kept.id}/content`).expect(200);
    });

    it("a blob storage cannot remove stays queued and is tried again", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      await a.browser.delete(`${a.files}/${file.id}`).expect(204);
      const cleanup = t.app.get(StorageCleanup);

      storage.failWith = new ProviderUnavailable("storage_eio", { retryable: false });
      expect(await cleanup.drain()).toEqual({ removed: 0, failed: 2 });
      expect((await t.prisma.storageDeletion.findMany()).map((row) => [row.attempts, row.lastError])).toEqual([
        [1, "storage_eio"],
        [1, "storage_eio"],
      ]);
      expect(storage.blobs.size).toBe(2);

      storage.failWith = null;
      expect(await cleanup.drain()).toEqual({ removed: 2, failed: 0 });
      expect(storage.blobs.size).toBe(0);
    });

    it("deleting a workspace queues every blob it had", async () => {
      const a = await setUp();
      await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201);
      await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: png, name: "logo.png" }).expect(201);
      const elsewhere = `/v1/workspaces/${a.workspaces[1]!.id}/files`;
      await a.browser.upload(elsewhere, { kind: "logo", slot: "main" }, { bytes: png, name: "logo.png" }).expect(201);

      await t.prisma.workspace.delete({ where: { id: a.workspaceId } });
      expect(await t.prisma.storageDeletion.count()).toBe(4);
      expect(await t.app.get(StorageCleanup).drain()).toEqual({ removed: 4, failed: 0 });
      // Only the other workspace's blobs are left.
      expect([...storage.blobs.keys()].every((key) => key.startsWith(`workspaces/${a.workspaces[1]!.id}/`))).toBe(true);
      expect(storage.blobs.size).toBe(2);
    });
  });

  describe("when storage fails", () => {
    it("says so, stores nothing and gives the space back", async () => {
      const a = await setUp();
      storage.failWith = new ProviderUnavailable("storage_enospc", { retryable: false });
      expect((await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(503)).body.errorCode).toBe("storage_unavailable");

      expect(await storageBytes(a.workspaceId)).toBe(0);
      expect((await t.prisma.workspaceFile.findMany()).map((row) => row.status)).toEqual(["failed", "failed"]);
      expect((await a.browser.get(a.files).expect(200)).body.data).toMatchObject({ items: [], total: 0 });
      expect(logs.join("")).toContain("file.upload_failed");

      // A file whose blob is gone reads as not there; storage down reads as that.
      storage.failWith = null;
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      storage.failWith = new ProviderUnavailable("storage_eio", { retryable: false });
      expect((await a.browser.get(`${a.files}/${file.id}/content`).expect(503)).body.errorCode).toBe("storage_unavailable");
      storage.failWith = null;
      storage.blobs.clear();
      expect((await a.browser.get(`${a.files}/${file.id}/content`).expect(404)).body.errorCode).toBe("not_found");
    });

    it("the sweep gives back the space of an upload that never finished, and later deletes failed rows", async () => {
      const a = await setUp();
      const file = (await a.browser.upload(a.files, { kind: "photo" }, photo()).expect(201)).body.data;
      // As if the process had stopped between taking the space and writing the blobs.
      await t.prisma.workspaceFile.updateMany({ data: { status: "uploading" } });
      const cleanup = t.app.get(StorageCleanup);

      t.clock.advance(HOUR_MS - 60_000);
      expect(await cleanup.sweep()).toEqual({ stale: 0, deleted: 0 });
      expect(await storageBytes(a.workspaceId)).toBe(file.sizeBytes);

      t.clock.advance(2 * 60_000);
      expect(await cleanup.sweep()).toEqual({ stale: 2, deleted: 0 });
      expect(await storageBytes(a.workspaceId)).toBe(0);
      expect(await cleanup.sweep()).toEqual({ stale: 0, deleted: 0 });

      t.clock.advance(7 * 24 * HOUR_MS);
      expect(await cleanup.sweep()).toEqual({ stale: 0, deleted: 2 });
      expect(await t.prisma.workspaceFile.count()).toBe(0);
      // Their blobs were written in this case: the database queued them.
      expect(await t.prisma.storageDeletion.count()).toBe(2);
      expect(await storageBytes(a.workspaceId)).toBe(0);
    });
  });
});

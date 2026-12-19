import { getQueueToken } from "@nestjs/bullmq";
import type { Queue } from "bullmq";
import sharp from "sharp";
import { essential } from "@orvistra/templates";
import { FILE_STORAGE, type FileStorage } from "@/infra/providers/storage/file-storage.port";
import { StorageChecks, StorageCleanup } from "@/modules/core/files/files.module";
import { StorePictures, SYNC_PICTURES_QUEUE } from "@/modules/core/sites/sites.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const KEY = "test-storefront-internal-key-current-not-real";
const FACTS = { slug: "test-store-1", country: "EG", languages: ["en"], defaultLanguage: "en" };
const png = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
const ICONS = ["icon-32.png", "icon-180.png", "icon-192.png", "icon-512.png"];

/** docs/features/sites/pictures.md */
describe("Stores: public copies of a store's pictures (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief"]) await t.setFlag(flag, true);
    await queue().obliterate({ force: true });
    // The simulated storage lives as long as the app: each test starts with none of the last one's blobs.
    for (const key of await storage().list("")) await storage().delete(key);
  });
  afterAll(() => t.app.close());

  const storage = () => t.app.get<FileStorage>(FILE_STORAGE, { strict: false });
  const queue = () => t.app.get<Queue>(getQueueToken(SYNC_PICTURES_QUEUE), { strict: false });
  const queued = async () => (await queue().getJobs(["waiting", "delayed", "prioritized"])).map((job) => job.data.storeId as string);
  const sync = (storeId: string) => t.app.get(StorePictures).sync(storeId);
  const site = async (storeId: string) => (await t.http().get("/v1/storefront/store/site").set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId).expect(200)).body.data;
  const publicKeys = async () => (await storage().list("public/")).sort();
  const bytesAt = async (key: string) => {
    const parts: Buffer[] = [];
    for await (const part of (await storage().get(key)).stream) parts.push(Buffer.from(part as Uint8Array));
    return Buffer.concat(parts);
  };
  const setPublic = (storeId: string, on: boolean) => t.prisma.store.update({ where: { id: storeId }, data: { publishedAt: on ? t.clock.now() : null } });
  const patch = (s: { browser: Awaited<ReturnType<typeof store>>["browser"]; base: string }, changes: object) =>
    s.browser.patch(`${s.base}/store/site`, { template: "essential", version: essential.version, changes }).expect(200);

  /** A store with an address, a picture on its home page (1200 wide) and a main logo (240 wide). A draft. */
  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const base = `/v1/workspaces/${workspaceId}`;
    const storeId = (await a.browser.put(`${base}/store`, { ...FACTS, slug }).expect(200)).body.data.id as string;
    const hero = (await a.browser.upload(`${base}/files`, { kind: "photo" }, { bytes: await png(1200, 900), name: "hero.png" }).expect(201)).body.data.id as string;
    const logo = (await a.browser.upload(`${base}/files`, { kind: "logo", slot: "main" }, { bytes: await png(240, 80), name: "logo.png" }).expect(201)).body.data.id as string;
    await a.browser.patch(`${base}/store/site`, { template: "essential", version: essential.version, changes: { "home.hero.picture": hero } }).expect(200);
    return { ...a, workspaceId, base, storeId, hero, logo };
  }

  it("makes none for a draft: its pictures are nobody's to see", async () => {
    const s = await store();
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 0 });
    expect(await publicKeys()).toEqual([]);
    const { pictures } = await site(s.storeId);
    expect(pictures[s.hero]).toEqual({ width: 1200, height: 900 });
    expect(await queued()).toEqual([]);
  });

  it("makes a public store's pictures in the set widths, never enlarged, and its logo's icons and share picture", async () => {
    const s = await store();
    const files = await t.prisma.workspaceFile.count({ where: { workspaceId: s.workspaceId } });
    await setPublic(s.storeId, true);
    // The page is drawn before the worker ran: the pictures come through the API, and the worker is asked.
    expect((await site(s.storeId)).pictures[s.hero].copies).toBeUndefined();
    expect(await queued()).toEqual([s.storeId]);

    expect(await sync(s.storeId)).toEqual({ made: 2, removed: 0 });
    const { pictures } = await site(s.storeId);
    expect(pictures[s.hero]).toEqual({ width: 1200, height: 900, copies: { version: "v1", names: ["320.webp", "640.webp", "1024.webp", "1200.webp"] } });
    // The store's background is white until it chooses one: part of the logo's address.
    expect(pictures[s.logo].copies).toEqual({ version: "v1-ffffff", names: ["240.webp", ...ICONS, "share.jpg"] });
    const at = (fileId: string, version: string, name: string) => `public/stores/${s.storeId}/${fileId}/${version}/${name}`;
    expect(await publicKeys()).toEqual([...pictures[s.hero].copies.names.map((name: string) => at(s.hero, "v1", name)), ...pictures[s.logo].copies.names.map((name: string) => at(s.logo, "v1-ffffff", name))].sort());

    expect(await sharp(await bytesAt(at(s.hero, "v1", "640.webp"))).metadata()).toMatchObject({ format: "webp", width: 640, height: 480 });
    expect(await sharp(await bytesAt(at(s.logo, "v1-ffffff", "icon-180.png"))).metadata()).toMatchObject({ format: "png", width: 180, height: 180 });
    expect(await sharp(await bytesAt(at(s.logo, "v1-ffffff", "share.jpg"))).metadata()).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
    // The copies are not the account's files: nothing more is counted or listed.
    expect(await t.prisma.workspaceFile.count({ where: { workspaceId: s.workspaceId } })).toBe(files);
    // Again changes nothing.
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 0 });
  });

  it("follows what the store shows: a new background makes the logo's again, a picture taken off the page loses its copies", async () => {
    const s = await store();
    await setPublic(s.storeId, true);
    await sync(s.storeId);
    await queue().obliterate({ force: true });

    // A save on a public store asks the worker; until it has run, the logo on the old background is not offered.
    await patch(s, { "theme.colors.background": "#0A7F5B" });
    expect(await queued()).toEqual([s.storeId]);
    const before = await site(s.storeId);
    expect(before.pictures[s.logo].copies).toBeUndefined();
    expect(before.pictures[s.hero].copies).toMatchObject({ version: "v1" });
    expect(await sync(s.storeId)).toEqual({ made: 1, removed: 0 });
    expect((await site(s.storeId)).pictures[s.logo].copies).toMatchObject({ version: "v1-0a7f5b" });
    // The old background's copies wait to be removed, and are once the cleanup has run.
    expect((await t.prisma.storageDeletion.findMany()).every((row) => row.storageKey.includes("/v1-ffffff/"))).toBe(true);
    expect(await t.prisma.storageDeletion.count()).toBe(6);
    await t.app.get(StorageCleanup).drain();
    expect((await publicKeys()).some((key) => key.includes("/v1-ffffff/"))).toBe(false);

    await patch(s, { "home.hero.picture": null });
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 1 });
    await t.app.get(StorageCleanup).drain();
    expect((await publicKeys()).every((key) => key.includes(`/${s.logo}/`))).toBe(true);
    expect(await t.prisma.storePublicPicture.count()).toBe(1);
  });

  it("removes every copy when the store stops being public, and leaves another store's alone", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    for (const one of [s, other]) {
      await setPublic(one.storeId, true);
      await sync(one.storeId);
    }
    await setPublic(s.storeId, false);
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 2 });
    await t.app.get(StorageCleanup).drain();
    const keys = await publicKeys();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((key) => key.startsWith(`public/stores/${other.storeId}/`))).toBe(true);
    expect((await site(s.storeId)).pictures[s.hero].copies).toBeUndefined();

    // Suspended by staff: the same.
    await t.prisma.store.update({ where: { id: other.storeId }, data: { suspendedAt: t.clock.now() } });
    expect(await sync(other.storeId)).toEqual({ made: 0, removed: 2 });
    await t.app.get(StorageCleanup).drain();
    expect(await publicKeys()).toEqual([]);
    // The files themselves are untouched.
    for (const one of [s, other]) expect(await t.prisma.workspaceFile.count({ where: { id: { in: [one.hero, one.logo] }, status: "ready" } })).toBe(2);
  });

  it("drops the copies of a file that was deleted, and the nightly check removes a deleted store's", async () => {
    const s = await store();
    await setPublic(s.storeId, true);
    await sync(s.storeId);
    // The nightly check knows the copies by their rows: none is taken for a blob with no owner.
    expect((await t.app.get(StorageChecks).run()).orphansRemoved).toBe(0);
    expect((await publicKeys()).length).toBe(10);

    await s.browser.delete(`${s.base}/files/${s.hero}`).expect(204);
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 1 });
    await t.app.get(StorageCleanup).drain();
    expect((await publicKeys()).length).toBe(6);

    // The store goes with its workspace: its rows too, and the check then finds its copies owned by nothing.
    await t.prisma.store.delete({ where: { id: s.storeId } });
    expect(await t.prisma.storePublicPicture.count()).toBe(0);
    expect((await t.app.get(StorageChecks).run({ force: true })).orphansRemoved).toBe(6);
    expect(await publicKeys()).toEqual([]);
  });
});

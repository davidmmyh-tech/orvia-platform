import sharp from "sharp";
import { essential } from "@orvistra/templates";
import { FILE_STORAGE, type FileStorage } from "@/infra/providers/storage/file-storage.port";
import { Files } from "@/modules/core/files/files.module";
import { StorePictures } from "@/modules/core/sites/sites.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, type TestApp } from "./helpers";

const KEY = "test-storefront-internal-key-current-not-real";
const FACTS = { slug: "test-store-1", languages: ["en"], defaultLanguage: "en" };
const png = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
/** Bytes that start as an MP4 does, then 4,000 bytes that count up: a part of it is known by what it holds. Nothing here plays a video. */
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom", "latin1"), Buffer.from(Array.from({ length: 4000 }, (_, at) => at % 251))]);

/** A response read as its bytes: nothing reads a video as text. */
const raw = (res: NodeJS.ReadableStream, done: (error: Error | null, body: Buffer) => void): void => {
  const parts: Buffer[] = [];
  res.on("data", (part: Buffer) => parts.push(part));
  res.on("end", () => done(null, Buffer.concat(parts)));
};

/** docs/features/videos.md, "On the store"; docs/features/sites/pictures.md, "Videos" */
describe("Stores: a video on a store (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief", "site_pages"]) await t.setFlag(flag, true);
    // The simulated storage lives as long as the app: each test starts with none of the last one's blobs.
    for (const key of await storage().list("")) await storage().delete(key);
  });
  afterAll(() => t.app.close());

  const storage = () => t.app.get<FileStorage>(FILE_STORAGE, { strict: false });
  const asStore = (storeId: string, path: string) => t.http().get(`/v1/storefront${path}`).set("x-orvistra-internal-key", KEY).set("x-orvistra-store-id", storeId);
  const site = async (storeId: string) => (await asStore(storeId, "/store/site").expect(200)).body.data;
  const sync = (storeId: string) => t.app.get(StorePictures).sync(storeId);
  const bytesAt = async (key: string) => {
    const parts: Buffer[] = [];
    for await (const part of (await storage().get(key)).stream) parts.push(Buffer.from(part as Uint8Array));
    return Buffer.concat(parts);
  };
  const setPublic = (storeId: string, on: boolean) => t.prisma.store.update({ where: { id: storeId }, data: { publishedAt: on ? t.clock.now() : null } });

  /** An account whose first workspace has a store with an address (a draft) and a video the team made: tall, ten seconds, still temporary. */
  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    const base = `/v1/workspaces/${workspaceId}`;
    const storeId = (await a.browser.put(`${base}/store`, { ...FACTS, slug }).expect(200)).body.data.id as string;
    const made = await t.app.get(Files, { strict: false }).storeMade({ workspaceId, userId: a.owner.id, bytes: MP4, type: "video/mp4", poster: await png(720, 1280), width: 720, height: 1280, durationMs: 10_000 });
    const patch = (changes: object) => a.browser.patch(`${base}/store/site`, { template: "essential", version: essential.version, changes });
    return { ...a, workspaceId, base, storeId, video: made.id, patch };
  }
  const FACTS_OF_VIDEO = { width: 720, height: 1280, durationMs: 10_000, sound: false, poster: { width: 270, height: 480 } };

  it("a template's video setting takes a video of the workspace, keeps it, and the store's site lists it", async () => {
    const s = await store();
    expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: s.video } })).expiresAt).not.toBeNull();
    expect((await site(s.storeId)).videos).toEqual({});

    const saved = (await s.patch({ "home.hero.video": s.video }).expect(200)).body.data;
    expect(saved.settings.home.hero.video).toBe(s.video);
    expect(saved.videos).toEqual({ [s.video]: FACTS_OF_VIDEO });
    // What a store shows is kept: a video the team made would otherwise be deleted within days.
    expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: s.video } })).expiresAt).toBeNull();
    const shown = await site(s.storeId);
    expect(shown.videos).toEqual({ [s.video]: FACTS_OF_VIDEO });
    // A video is not one of its pictures, and no model.
    expect(shown.pictures).toEqual({});
    expect(shown.models).toEqual([]);

    // Taken off again; and a deleted video is no longer the store's, though the setting still names it.
    expect((await s.patch({ "home.hero.video": null }).expect(200)).body.data.videos).toEqual({});
    await s.patch({ "home.hero.video": s.video }).expect(200);
    await s.browser.delete(`${s.base}/files/${s.video}`).expect(204);
    expect((await site(s.storeId)).videos).toEqual({});
  });

  it("refuses a video setting that names anything but a ready video of this workspace, and saves none of it", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    const photo = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await png(600, 400), name: "photo.png" }).expect(201)).body.data.id as string;
    const refusal = async (changes: object) => {
      const res = await s.patch(changes).expect(400);
      expect(res.body.errorCode).toBe("validation_failed");
      return res.body.details;
    };
    // A picture, another workspace's video, an id nothing has; an address is no id at all.
    expect(await refusal({ "home.hero.video": photo })).toEqual([{ field: "home.hero.video", rule: "not_a_video" }]);
    expect(await refusal({ "home.hero.video": other.video })).toEqual([{ field: "home.hero.video", rule: "not_a_video" }]);
    expect(await refusal({ "home.hero.video": "00000000-0000-4000-8000-00000000dead" })).toEqual([{ field: "home.hero.video", rule: "not_a_video" }]);
    expect(await refusal({ "home.hero.video": "https://example.test/video.mp4" })).toEqual([{ field: "home.hero.video", rule: "not_a_video" }]);
    // A video is no picture either.
    expect(await refusal({ "home.hero.picture": s.video })).toEqual([{ field: "home.hero.picture", rule: "not_a_picture" }]);
    // One refusal refuses the whole save.
    expect(await refusal({ "home.hero.title": { en: "Bags", ar: "" }, "home.hero.video": photo })).toEqual([{ field: "home.hero.video", rule: "not_a_video" }]);
    expect(await t.prisma.storeTemplateSettings.count({ where: { storeId: s.storeId } })).toBe(0);
  });

  it("serves a store's video as a stream, whole or the part a player asks for, and its poster as a picture", async () => {
    const s = await store();
    await s.patch({ "home.hero.video": s.video }).expect(200);

    const whole = await asStore(s.storeId, `/store/videos/${s.video}`).buffer(true).parse(raw as never).expect(200);
    expect(whole.headers["content-type"]).toBe("video/mp4");
    expect(whole.headers["accept-ranges"]).toBe("bytes");
    expect(whole.headers["content-length"]).toBe(String(MP4.length));
    expect(whole.headers["x-content-type-options"]).toBe("nosniff");
    expect((whole.body as Buffer).equals(MP4)).toBe(true);

    const part = (range: string) => asStore(s.storeId, `/store/videos/${s.video}`).set("Range", range).buffer(true).parse(raw as never);
    const first = await part("bytes=0-99").expect(206);
    expect(first.headers["content-range"]).toBe(`bytes 0-99/${String(MP4.length)}`);
    expect(first.headers["content-length"]).toBe("100");
    expect((first.body as Buffer).equals(MP4.subarray(0, 100))).toBe(true);
    const tail = await part("bytes=-10").expect(206);
    expect(tail.headers["content-range"]).toBe(`bytes ${String(MP4.length - 10)}-${String(MP4.length - 1)}/${String(MP4.length)}`);
    expect((tail.body as Buffer).equals(MP4.subarray(MP4.length - 10))).toBe(true);
    const rest = await part("bytes=4000-").expect(206);
    expect((rest.body as Buffer).equals(MP4.subarray(4000))).toBe(true);
    // A part past the end is not in the file; a header that is not understood is ignored.
    const past = await asStore(s.storeId, `/store/videos/${s.video}`).set("Range", `bytes=${String(MP4.length)}-`).expect(416);
    expect(past.headers["content-range"]).toBe(`bytes */${String(MP4.length)}`);
    expect(past.body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "range", rule: "unsatisfiable" }] });
    await asStore(s.storeId, `/store/videos/${s.video}`).set("Range", "bytes=0-1,5-9").expect(200);

    // Its poster is one of the store's pictures to ask for, by the video's own id: the thumbnail the file keeps.
    const poster = await asStore(s.storeId, `/store/pictures/${s.video}`).buffer(true).expect(200);
    expect(poster.headers["content-type"]).toBe("image/webp");
    expect(await sharp(poster.body as Buffer).metadata()).toMatchObject({ format: "webp", width: 270, height: 480 });
  });

  it("serves only a video the store shows: no other file of the workspace, and never another store's", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    const photo = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await png(600, 400), name: "photo.png" }).expect(201)).body.data.id as string;
    // Not named by anything yet.
    expect((await asStore(s.storeId, `/store/videos/${s.video}`).expect(404)).body.errorCode).toBe("not_found");
    await asStore(s.storeId, `/store/pictures/${s.video}`).expect(404);
    await s.patch({ "home.hero.video": s.video, "home.hero.picture": photo }).expect(200);
    await asStore(s.storeId, `/store/videos/${s.video}`).expect(200);
    // A picture the store shows is no video; another store reaches neither, even when its own settings name the file.
    await asStore(s.storeId, `/store/videos/${photo}`).expect(404);
    await asStore(other.storeId, `/store/videos/${s.video}`).expect(404);
    await t.prisma.storeTemplateSettings.create({ data: { storeId: other.storeId, templateKey: "essential", version: essential.version, settings: { home: { hero: { video: s.video } } }, updatedAt: t.clock.now() } });
    expect((await site(other.storeId)).videos).toEqual({});
    await asStore(other.storeId, `/store/videos/${s.video}`).expect(404);
    await asStore(other.storeId, `/store/pictures/${s.video}`).expect(404);
    // Only the sites app asks; and an id that is none.
    await t.http().get(`/v1/storefront/store/videos/${s.video}`).set("x-orvistra-store-id", s.storeId).expect(401);
    await asStore(s.storeId, "/store/videos/not-an-id").expect(400);
    // Deleted: gone from here at once.
    await s.browser.delete(`${s.base}/files/${s.video}`).expect(204);
    await asStore(s.storeId, `/store/videos/${s.video}`).expect(404);
  });

  it("copies a public store's video as it is, with its poster in the pictures' widths, and removes them when it is taken off", async () => {
    const s = await store();
    await s.patch({ "home.hero.video": s.video }).expect(200);
    // A draft has no copies.
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 0 });
    expect(await storage().list("public/")).toEqual([]);

    await setPublic(s.storeId, true);
    const files = await t.prisma.workspaceFile.count({ where: { workspaceId: s.workspaceId } });
    const { storageBytes } = await t.prisma.workspace.findUniqueOrThrow({ where: { id: s.workspaceId } });
    // Drawn before the worker ran: the video comes through the API.
    expect((await site(s.storeId)).videos[s.video].copies).toBeUndefined();
    expect(await sync(s.storeId)).toEqual({ made: 1, removed: 0 });
    const shown = (await site(s.storeId)).videos[s.video];
    expect(shown).toEqual({ ...FACTS_OF_VIDEO, copies: { version: "v1", names: ["270.webp", "video.mp4"] } });
    const at = (name: string) => `public/stores/${s.storeId}/${s.video}/v1/${name}`;
    expect((await storage().list("public/")).sort()).toEqual([at("270.webp"), at("video.mp4")]);
    // The file as it is: never encoded again.
    expect((await bytesAt(at("video.mp4"))).equals(MP4)).toBe(true);
    expect(await sharp(await bytesAt(at("270.webp"))).metadata()).toMatchObject({ format: "webp", width: 270, height: 480 });
    // The copies are not the account's files: nothing more is listed or counted.
    expect(await t.prisma.workspaceFile.count({ where: { workspaceId: s.workspaceId } })).toBe(files);
    expect((await t.prisma.workspace.findUniqueOrThrow({ where: { id: s.workspaceId } })).storageBytes).toBe(storageBytes);
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 0 });

    // Taken off the page: its copies are queued for removal, and the store names none.
    await s.patch({ "home.hero.video": null }).expect(200);
    expect(await sync(s.storeId)).toEqual({ made: 0, removed: 1 });
    expect(await t.prisma.storePublicPicture.count({ where: { storeId: s.storeId, fileId: s.video } })).toBe(0);
    expect((await t.prisma.storageDeletion.findMany({ select: { storageKey: true } })).map((row) => row.storageKey).sort()).toEqual([at("270.webp"), at("video.mp4")]);
  });

  describe("in a custom page", () => {
    interface Page { id: string; revision: number }
    const pages = (s: { base: string }) => `${s.base}/store/pages`;
    const add = async (s: Awaited<ReturnType<typeof store>>) => (await s.browser.post(pages(s), { kind: "extra", title: { en: "Winter sale", ar: "" } }).expect(201)).body.data as Page;
    const write = (s: Awaited<ReturnType<typeof store>>, page: Page, html: string) => s.browser.put(`${pages(s)}/${page.id}/draft`, { language: "en", revision: page.revision, html, css: "" });

    it("a video block names a video of the workspace or another host's video, and the page says what each of its own is", async () => {
      const s = await store();
      const page = await add(s);
      const saved = (await write(s, page, `<h1>Winter</h1><div data-block="video" data-file="${s.video.toUpperCase()}"></div><div data-block="video" data-host="youtube" data-video="abcDEF12345"></div>`).expect(200)).body.data;
      expect(saved.removed).toEqual([]);
      // As the editor opens it again: the same blocks, the file's id as it is kept.
      expect(saved.source.html).toBe(`<h1>Winter</h1><div data-block="video" data-file="${s.video}"></div><div data-block="video" data-host="youtube" data-video="abcDEF12345"></div>`);
      const { draft } = await t.prisma.storePage.findUniqueOrThrow({ where: { id: page.id }, select: { draft: true } });
      expect(draft).toEqual({ en: { tree: [{ tag: "h1", children: ["Winter"] }, { block: "video", file: s.video }, { block: "video", host: "youtube", video: "abcDEF12345" }], css: "" } });
      // Kept: what a page shows is not deleted with the temporary files.
      expect((await t.prisma.workspaceFile.findUniqueOrThrow({ where: { id: s.video } })).expiresAt).toBeNull();

      // The draft's preview asks for it, and is answered: what the video is, and the video itself.
      const drawn = (await asStore(s.storeId, "/pages/winter-sale?show=draft").expect(200)).body.data;
      expect(drawn.videoFacts).toEqual({ [s.video]: FACTS_OF_VIDEO });
      expect(drawn.pictureFacts).toEqual({});
      await asStore(s.storeId, `/store/videos/${s.video}`).expect(200);
      await asStore(s.storeId, `/store/pictures/${s.video}`).expect(200);
      // The site's own answer does not list it: it is the page's.
      expect((await site(s.storeId)).videos).toEqual({});

      // Published on a public store: it gets its copies like the site's own.
      await setPublic(s.storeId, true);
      await s.browser.post(`${pages(s)}/${page.id}/publish`, { revision: saved.revision }).expect(200);
      expect(await sync(s.storeId)).toEqual({ made: 1, removed: 0 });
      expect((await asStore(s.storeId, "/pages/winter-sale").expect(200)).body.data.videoFacts).toEqual({ [s.video]: { ...FACTS_OF_VIDEO, copies: { version: "v1", names: ["270.webp", "video.mp4"] } } });

      // The video is deleted: the block stays in the page, and nothing is said of it, so it is not drawn.
      await s.browser.delete(`${s.base}/files/${s.video}`).expect(204);
      expect((await asStore(s.storeId, "/pages/winter-sale").expect(200)).body.data.videoFacts).toEqual({});
    });

    it("refuses a block whose file is no ready video of this workspace, and leaves out one that names nothing", async () => {
      const s = await store();
      const other = await store("owner-2@example.test", "test-store-2");
      const photo = (await s.browser.upload(`${s.base}/files`, { kind: "photo" }, { bytes: await png(600, 400), name: "photo.png" }).expect(201)).body.data.id as string;
      const page = await add(s);
      for (const file of [photo, other.video, "00000000-0000-4000-8000-00000000dead"]) {
        const res = await write(s, page, `<h1>Winter</h1><div data-block="video" data-file="${file}"></div>`).expect(400);
        expect(res.body).toMatchObject({ errorCode: "validation_failed", details: [{ field: "html", rule: "not_a_video" }] });
      }
      expect((await t.prisma.storePage.findUniqueOrThrow({ where: { id: page.id } })).revision).toBe(0);
      // An address is no file, and a block with a file is never read as another host's video.
      const saved = (await write(s, page, `<h1>Winter</h1><div data-block="video" data-file="https://example.test/v.mp4" data-host="youtube" data-video="abcDEF12345"></div>`).expect(200)).body.data;
      expect(saved.removed).toEqual([{ kind: "block", name: "video" }]);
      expect(saved.source.html).toBe("<h1>Winter</h1>");
    });

    it("keeps a page saved before videos of the workspace could be placed: another host's video reads as it did", async () => {
      const s = await store();
      const page = await add(s);
      // As stored by an older release, written straight to the row.
      const tree = [{ tag: "h1", children: ["Winter"] }, { block: "video", host: "vimeo", video: "123456789" }];
      await t.prisma.storePage.update({ where: { id: page.id }, data: { draft: { en: { tree, css: "" } }, revision: 1 } });
      const opened = (await s.browser.get(`${pages(s)}/${page.id}`).expect(200)).body.data;
      // The database keeps a block's parts in its own order: the same block, whichever comes first.
      for (const part of ["<h1>Winter</h1><div ", 'data-block="video"', 'data-host="vimeo"', 'data-video="123456789"']) expect(opened.draft.en.html).toContain(part);
      const again = (await write(s, { id: page.id, revision: 1 }, opened.draft.en.html).expect(200)).body.data;
      expect(again.removed).toEqual([]);
      expect((await asStore(s.storeId, "/pages/winter-sale?show=draft").expect(200)).body.data).toMatchObject({ bodies: { en: { tree } }, videoFacts: {} });
    });
  });
});

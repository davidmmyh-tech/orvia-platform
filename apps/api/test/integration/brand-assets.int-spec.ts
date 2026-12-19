// First: real log lines are written, so the spec can check them for leaks.
import { savedEnv } from "./customer-auth.env";
import sharp from "sharp";
import type { SimulatedStorage } from "@/infra/providers/storage/adapters/simulated-storage.adapter";
import { FILE_STORAGE } from "@/infra/providers/storage/file-storage.port";
import { BrandKits } from "@/modules/core/brand/brand.module";
import { Briefs } from "@/modules/core/brief/brief.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const NO_SUCH_ID = "0e1f2a3b-4c5d-4a6b-9c7d-8a1d2c3b4e5f";
const BUSINESS = { offer: "Handmade leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
const AUDIENCE = { who: "Gift buyers", why: "A gift that lasts", language: "en", dialect: null };
const VOICE = { tones: ["warm", "premium"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: null };
const PRODUCT = { name: "Classic tote", description: "A large leather tote", difference: "Stitched by hand", isKey: true };

const picture = (r: number, size = 64) => sharp({ create: { width: size, height: size, channels: 4, background: { r, g: 120, b: 200, alpha: 1 } } });

/** docs/features/brand-assets.md */
describe("Brand assets (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });
  let storage: SimulatedStorage;
  let logoA: Buffer;
  let logoB: Buffer;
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
    logoA = await picture(10).png().toBuffer();
    logoB = await picture(250, 96).webp().toBuffer();
    jpeg = await picture(90, 200).jpeg().toBuffer();
  });

  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    storage.blobs.clear();
    storage.failWith = null;
    logs.length = 0;
    await t.setFlag("brand_assets", true);
    await t.setFlag("workspace_brief", true);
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
    const base = `/v1/workspaces/${workspaceId}`;
    return { ...a, workspaceId, brand: `${base}/brand`, files: `${base}/files`, brief: `${base}/brief` };
  }
  const storageBytes = async (workspaceId: string) => Number((await t.prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } })).storageBytes);

  describe("colours and fonts", () => {
    it("starts empty, with the fonts on offer", async () => {
      const a = await setUp();
      const brand = (await a.browser.get(a.brand).expect(200)).body.data;
      expect(brand).toMatchObject({ logos: { main: null, dark: null }, colors: [], fonts: { heading: null, body: null }, canEdit: true });
      expect(brand.fontChoices).toContain("Cairo");
      expect(brand.fontChoices.length).toBeGreaterThan(5);
    });

    it("adds, changes and removes colours one at a time; the hex is stored one way", async () => {
      const a = await setUp();
      const navy = (await a.browser.post(`${a.brand}/colors`, { hex: "1a2b3c", name: "  Deep   navy ", role: "main" }).expect(201)).body.data;
      expect(navy).toEqual({ id: navy.id, hex: "#1A2B3C", name: "Deep navy", role: "main" });
      t.clock.advance(1000);
      const spare = (await a.browser.post(`${a.brand}/colors`, { hex: "#abc" }).expect(201)).body.data;
      expect(spare).toEqual({ id: spare.id, hex: "#AABBCC", name: null, role: null });
      expect((await a.browser.get(a.brand).expect(200)).body.data.colors).toEqual([navy, spare]);

      expect((await a.browser.put(`${a.brand}/colors/${spare.id}`, { hex: "#C9A227", name: "Gold", role: "accent" }).expect(200)).body.data).toEqual({ id: spare.id, hex: "#C9A227", name: "Gold", role: "accent" });
      // Changing a colour without its name or role clears them.
      expect((await a.browser.put(`${a.brand}/colors/${navy.id}`, { hex: "#1A2B3C", name: null, role: null }).expect(200)).body.data).toEqual({ id: navy.id, hex: "#1A2B3C", name: null, role: null });

      await a.browser.delete(`${a.brand}/colors/${navy.id}`).expect(204);
      await a.browser.delete(`${a.brand}/colors/${navy.id}`).expect(404);
      expect((await a.browser.get(a.brand).expect(200)).body.data.colors.map((c: { id: string }) => c.id)).toEqual([spare.id]);

      const logged = logs.join("");
      expect(logged).toContain("brand.color_saved");
      expect(logged).not.toContain("Deep navy");
      expect(logged).not.toContain("Gold");
    });

    it("refuses what is not a colour, an unknown role and a long name", async () => {
      const a = await setUp();
      for (const hex of ["red", "#12345", "#GGGGGG", ""]) {
        const res = await a.browser.post(`${a.brand}/colors`, { hex }).expect(400);
        expect(res.body.details).toContainEqual({ field: "hex", rule: "isHexColor" });
      }
      expect((await a.browser.post(`${a.brand}/colors`, { hex: "#000", role: "primary" }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.post(`${a.brand}/colors`, { hex: "#000", name: "x".repeat(41) }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.post(`${a.brand}/colors`, {}).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.put(`${a.brand}/colors/${NO_SUCH_ID}`, { hex: "#000" }).expect(404)).body.errorCode).toBe("not_found");
      expect(await t.prisma.brandColor.count()).toBe(0);
    });

    it("saves the fonts by name: from the list, another name, or none", async () => {
      const a = await setUp();
      expect((await a.browser.put(`${a.brand}/fonts`, { heading: "Cairo", body: "  My  Own Font " }).expect(200)).body.data.fonts).toEqual({ heading: "Cairo", body: "My Own Font" });
      expect((await a.browser.put(`${a.brand}/fonts`, { heading: null, body: "" }).expect(200)).body.data.fonts).toEqual({ heading: null, body: null });
      expect((await a.browser.put(`${a.brand}/fonts`, { heading: "x".repeat(61), body: null }).expect(400)).body.errorCode).toBe("validation_failed");
      expect(await t.prisma.workspaceBrand.count()).toBe(1);
    });

    it("the brief the team reads carries the colours with a role and the fonts", async () => {
      const a = await setUp();
      await a.browser.put(`${a.brief}/business`, BUSINESS).expect(200);
      await a.browser.put(`${a.brief}/audience`, AUDIENCE).expect(200);
      await a.browser.put(`${a.brief}/voice`, VOICE).expect(200);
      await a.browser.post(`${a.brief}/products`, PRODUCT).expect(201);
      const before = await t.app.get(Briefs).compiled(a.workspaceId);
      expect(before).not.toContain("Brand colours");

      await a.browser.post(`${a.brand}/colors`, { hex: "#EEEEEE", name: "Spare" }).expect(201);
      await a.browser.post(`${a.brand}/colors`, { hex: "#1A2B3C", name: "Deep navy", role: "main" }).expect(201);
      await a.browser.put(`${a.brand}/fonts`, { heading: "Cairo", body: null }).expect(200);
      expect(await t.app.get(Briefs).compiled(a.workspaceId)).toBe(`${before}\nBrand colours: main #1A2B3C (Deep navy)\nFonts: headings Cairo`);
    });
  });

  describe("logos", () => {
    it("keeps one logo per slot: a new one replaces the old and gives its space back", async () => {
      const a = await setUp();
      expect((await a.browser.upload(a.files, { kind: "logo" }, { bytes: logoA, name: "logo.png" }).expect(400)).body.details).toEqual([{ field: "slot", rule: "isNotEmpty" }]);
      expect((await a.browser.upload(a.files, { kind: "photo", slot: "main" }, { bytes: jpeg, name: "p.jpg" }).expect(400)).body.details).toEqual([{ field: "slot", rule: "only_for_logos" }]);
      expect((await a.browser.upload(a.files, { kind: "logo", slot: "light" }, { bytes: logoA, name: "logo.png" }).expect(400)).body.errorCode).toBe("validation_failed");

      const first = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoA, name: "logo.png" }).expect(201)).body.data;
      const dark = (await a.browser.upload(a.files, { kind: "logo", slot: "dark" }, { bytes: logoA, name: "logo-dark.png" }).expect(201)).body.data;
      expect(first).toMatchObject({ kind: "logo", logoSlot: "main", photoLabel: null, productId: null });
      expect((await a.browser.get(a.brand).expect(200)).body.data.logos).toEqual({ main: first, dark });

      const second = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoB, name: "new-logo.webp" }).expect(201)).body.data;
      expect((await a.browser.get(a.brand).expect(200)).body.data.logos).toEqual({ main: second, dark });
      await a.browser.get(`${a.files}/${first.id}/content`).expect(404);
      expect(await t.prisma.workspaceFile.count({ where: { kind: "logo" } })).toBe(2);
      expect(await storageBytes(a.workspaceId)).toBe(second.sizeBytes + dark.sizeBytes);
      // The old logo's two blobs wait for the worker.
      expect(await t.prisma.storageDeletion.count()).toBe(2);

      await a.browser.delete(`${a.files}/${second.id}`).expect(204);
      expect((await a.browser.get(a.brand).expect(200)).body.data.logos).toEqual({ main: null, dark });
    });

    it("keeps the old logo when the new one cannot be stored", async () => {
      const a = await setUp();
      const first = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoA, name: "logo.png" }).expect(201)).body.data;
      // A JPEG is not a logo; and storage that is full takes nothing.
      await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: jpeg, name: "logo.jpg" }).expect(415);
      await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: true }, storageMb: { unlimited: false, max: 0 } } } });
      expect((await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoB, name: "new.webp" }).expect(403)).body.errorCode).toBe("storage_full");
      expect((await a.browser.get(a.brand).expect(200)).body.data.logos.main).toEqual(first);
      await a.browser.get(`${a.files}/${first.id}/content`).expect(200);
    });

    it("two uploads to one slot at once leave one logo", async () => {
      const a = await setUp();
      const results = await Promise.all([
        a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoA, name: "a.png" }),
        a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoB, name: "b.webp" }),
      ]);
      expect(results.map((res) => res.status)).toEqual([201, 201]);
      const logos = await t.prisma.workspaceFile.findMany({ where: { kind: "logo", status: "ready" } });
      expect(logos).toHaveLength(1);
      const main = (await a.browser.get(a.brand).expect(200)).body.data.logos.main;
      expect(await storageBytes(a.workspaceId)).toBe(main.sizeBytes);
    });
  });

  describe("photos", () => {
    it("takes a label and a product of the brief, lists by either, and changes them", async () => {
      const a = await setUp();
      const product = (await a.browser.post(`${a.brief}/products`, PRODUCT).expect(201)).body.data;
      const shot = (await a.browser.upload(a.files, { kind: "photo", label: "product", productId: product.id }, { bytes: jpeg, name: "tote.jpg" }).expect(201)).body.data;
      expect(shot).toMatchObject({ kind: "photo", photoLabel: "product", productId: product.id, logoSlot: null });
      t.clock.advance(1000);
      const plain = (await a.browser.upload(a.files, { kind: "photo" }, { bytes: jpeg, name: "team.jpg" }).expect(201)).body.data;
      expect(plain).toMatchObject({ photoLabel: null, productId: null });

      const ids = async (query: string) => (await a.browser.get(`${a.files}?${query}`).expect(200)).body.data.items.map((item: { id: string }) => item.id);
      expect(await ids("kind=photo")).toEqual([plain.id, shot.id]);
      expect(await ids("label=product")).toEqual([shot.id]);
      expect(await ids(`productId=${product.id}`)).toEqual([shot.id]);
      expect(await ids("label=team")).toEqual([]);

      expect((await a.browser.patch(`${a.files}/${plain.id}`, { label: "team" }).expect(200)).body.data).toMatchObject({ photoLabel: "team", productId: null });
      // A field left out stays; null clears it.
      expect((await a.browser.patch(`${a.files}/${shot.id}`, { label: "lifestyle" }).expect(200)).body.data).toMatchObject({ photoLabel: "lifestyle", productId: product.id });
      expect((await a.browser.patch(`${a.files}/${shot.id}`, { productId: null }).expect(200)).body.data).toMatchObject({ photoLabel: "lifestyle", productId: null });
      expect((await a.browser.patch(`${a.files}/${shot.id}`, { label: null, productId: product.id }).expect(200)).body.data).toMatchObject({ photoLabel: null, productId: product.id });

      // Removing the product keeps the photo, without its link.
      await a.browser.delete(`${a.brief}/products/${product.id}`).expect(204);
      expect((await a.browser.get(a.files).expect(200)).body.data.items.find((item: { id: string }) => item.id === shot.id)).toMatchObject({ productId: null });
    });

    it("a file's name and description are changed, on any listed file; the name also names the download", async () => {
      const a = await setUp();
      const photo = (await a.browser.upload(a.files, { kind: "photo", label: "team" }, { bytes: jpeg, name: "p.jpg" }).expect(201)).body.data;
      expect(photo).toMatchObject({ name: "p.jpg", description: null });

      const changed = (await a.browser.patch(`${a.files}/${photo.id}`, { name: "  Spring 2.5 offer  ", description: " The tote, from the front. " }).expect(200)).body.data;
      // Trimmed; what was left out stays.
      expect(changed).toMatchObject({ name: "Spring 2.5 offer", description: "The tote, from the front.", photoLabel: "team" });
      expect((await a.browser.get(`${a.files}/${photo.id}/content?download=1`).expect(200)).headers["content-disposition"]).toContain(encodeURIComponent("Spring 2.5 offer.jpg"));
      expect((await a.browser.get(`${a.files}?q=spring`).expect(200)).body.data.items.map((item: { id: string }) => item.id)).toEqual([photo.id]);

      // A field left out stays; an empty text or null clears it.
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { description: "" }).expect(200)).body.data).toMatchObject({ name: "Spring 2.5 offer", description: null });
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { name: null }).expect(200)).body.data).toMatchObject({ name: null });

      // A logo too: only the label and the product are for photos.
      const logo = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoA, name: "logo.png" }).expect(201)).body.data;
      expect((await a.browser.patch(`${a.files}/${logo.id}`, { name: "Main logo", description: "On white." }).expect(200)).body.data).toMatchObject({ name: "Main logo", description: "On white." });

      // A path keeps its last part, as an upload's name does; nothing left is refused, and so is too long a text.
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { name: "a/b/tote" }).expect(200)).body.data.name).toBe("tote");
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { name: "???" }).expect(400)).body.details).toEqual([{ field: "name", rule: "isNotEmpty" }]);
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { name: "n".repeat(121) }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { description: "d".repeat(501) }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { name: 5 }).expect(400)).body.errorCode).toBe("validation_failed");
    });

    it("refuses a product of another workspace, a label on a logo, and unknown values", async () => {
      const a = await setUp();
      const other = await fx.account("owner-2@example.test", ["Other Business"]);
      const theirs = (await other.browser.post(`/v1/workspaces/${other.workspaces[0]!.id}/brief/products`, PRODUCT).expect(201)).body.data;

      const refused = await a.browser.upload(a.files, { kind: "photo", productId: theirs.id }, { bytes: jpeg, name: "p.jpg" }).expect(400);
      expect(refused.body.details).toEqual([{ field: "productId", rule: "not_found" }]);
      expect(storage.blobs.size).toBe(0);
      expect(await storageBytes(a.workspaceId)).toBe(0);

      const photo = (await a.browser.upload(a.files, { kind: "photo" }, { bytes: jpeg, name: "p.jpg" }).expect(201)).body.data;
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { productId: theirs.id }).expect(400)).body.details).toEqual([{ field: "productId", rule: "not_found" }]);
      expect((await a.browser.patch(`${a.files}/${photo.id}`, { label: "selfie" }).expect(400)).body.errorCode).toBe("validation_failed");
      expect((await a.browser.upload(a.files, { kind: "photo", label: "selfie" }, { bytes: jpeg, name: "p.jpg" }).expect(400)).body.errorCode).toBe("validation_failed");

      const logo = (await a.browser.upload(a.files, { kind: "logo", slot: "main" }, { bytes: logoA, name: "logo.png" }).expect(201)).body.data;
      expect((await a.browser.patch(`${a.files}/${logo.id}`, { label: "team" }).expect(400)).body.details).toEqual([{ field: "label", rule: "only_for_photos" }]);
      expect((await a.browser.upload(a.files, { kind: "logo", slot: "dark", label: "team" }, { bytes: logoA, name: "logo.png" }).expect(400)).body.details).toEqual([{ field: "label", rule: "only_for_photos" }]);
      await a.browser.patch(`${a.files}/${NO_SUCH_ID}`, { label: "team" }).expect(404);
    });
  });

  describe("who", () => {
    it("a member reads the brand and changes nothing; an admin changes it; an outsider sees nothing", async () => {
      const a = await setUp();
      const color = (await a.browser.post(`${a.brand}/colors`, { hex: "#1A2B3C", role: "main" }).expect(201)).body.data;
      const photo = (await a.browser.upload(a.files, { kind: "photo" }, { bytes: jpeg, name: "p.jpg" }).expect(201)).body.data;
      const member = await fx.member(a.accountId, [a.workspaceId]);
      const accountAdmin = await fx.member(a.accountId, [], "admin-1@example.test", "admin");
      const other = await fx.account("owner-2@example.test", ["Other Business"]);

      expect((await member.browser.get(a.brand).expect(200)).body.data).toMatchObject({ canEdit: false, colors: [color] });
      for (const res of [
        await member.browser.post(`${a.brand}/colors`, { hex: "#000" }),
        await member.browser.put(`${a.brand}/colors/${color.id}`, { hex: "#000" }),
        await member.browser.delete(`${a.brand}/colors/${color.id}`),
        await member.browser.put(`${a.brand}/fonts`, { heading: "Cairo", body: null }),
        await member.browser.patch(`${a.files}/${photo.id}`, { label: "team" }),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body.errorCode).toBe("forbidden");
      }
      await member.browser.get(`/v1/workspaces/${a.workspaces[1]!.id}/brand`).expect(404);

      await accountAdmin.browser.put(`${a.brand}/fonts`, { heading: "Cairo", body: null }).expect(200);
      await accountAdmin.browser.patch(`${a.files}/${photo.id}`, { label: "team" }).expect(200);

      await other.browser.get(a.brand).expect(404);
      await other.browser.post(`${a.brand}/colors`, { hex: "#000" }).expect(404);
      // Another account's colour, through a workspace of their own.
      const theirs = `/v1/workspaces/${other.workspaces[0]!.id}/brand`;
      await other.browser.put(`${theirs}/colors/${color.id}`, { hex: "#000" }).expect(404);
      await other.browser.delete(`${theirs}/colors/${color.id}`).expect(404);
      await (await newBrowser(t)).get(a.brand).expect(401);
      expect((await a.browser.get(a.brand).expect(200)).body.data.colors).toEqual([color]);
    });

    it("with brand_assets off nothing changes and the brand still reads; with no plan the brand is still edited, and only new files wait", async () => {
      const a = await setUp();
      const color = (await a.browser.post(`${a.brand}/colors`, { hex: "#1A2B3C" }).expect(201)).body.data;
      const photo = (await a.browser.upload(a.files, { kind: "photo" }, { bytes: jpeg, name: "p.jpg" }).expect(201)).body.data;
      const writes = async () => [
        await a.browser.post(`${a.brand}/colors`, { hex: "#000" }),
        await a.browser.put(`${a.brand}/colors/${color.id}`, { hex: "#000" }),
        await a.browser.delete(`${a.brand}/colors/${color.id}`),
        await a.browser.put(`${a.brand}/fonts`, { heading: "Cairo", body: null }),
        await a.browser.patch(`${a.files}/${photo.id}`, { label: "team" }),
      ];

      await t.setFlag("brand_assets", false);
      for (const res of await writes()) expect([res.status, res.body.errorCode]).toEqual([403, "files_closed"]);
      expect((await a.browser.get(a.brand).expect(200)).body.data.colors).toEqual([color]);

      await t.setFlag("brand_assets", true);
      await t.prisma.accountTrial.deleteMany();
      for (const res of await writes()) expect(res.status).toBeLessThan(300);
      expect((await a.browser.upload(a.files, { kind: "photo" }, { bytes: jpeg, name: "q.jpg" }).expect(403)).body.errorCode).toBe("plan_required");
      expect((await a.browser.get(a.brand).expect(200)).body.data).toMatchObject({ colors: [expect.objectContaining({ hex: "#000000" })] });
    });

    it("the account's export carries each workspace's colours and fonts", async () => {
      const a = await setUp();
      await a.browser.post(`${a.brand}/colors`, { hex: "#1A2B3C", name: "Deep navy", role: "main" }).expect(201);
      await a.browser.put(`${a.brand}/fonts`, { heading: "Cairo", body: null }).expect(200);
      const brands = await t.app.get(BrandKits).exportFor(a.workspaces.map((w) => w.id));
      expect(brands).toEqual([
        { workspaceId: a.workspaceId, colors: [expect.objectContaining({ hex: "#1A2B3C", name: "Deep navy", role: "main" })], headingFont: "Cairo", bodyFont: null },
        { workspaceId: a.workspaces[1]!.id, colors: [], headingFont: null, bodyFont: null },
      ]);
    });
  });
});
